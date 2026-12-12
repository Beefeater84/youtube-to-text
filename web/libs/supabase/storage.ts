export const SUPABASE_BUCKET = "transcripts";

/** "https://abc.supabase.co/" -> "https://abc.supabase.co" */
export function normalizeProjectUrl(url: string): string {
  return url.trim().replace(/\/+$/, "");
}

/** Public URL of a file in the transcripts bucket. */
export function publicObjectUrl(projectUrl: string, objectPath: string): string {
  return `${normalizeProjectUrl(projectUrl)}/storage/v1/object/public/${SUPABASE_BUCKET}/${objectPath}`;
}

/**
 * New keys (sb_secret_...) are not JWTs: they go only in the apikey header,
 * the gateway turns them into a service_role JWT. Legacy service_role JWTs
 * also go in Authorization.
 */
export function authHeaders(key: string): Record<string, string> {
  if (key.startsWith("sb_")) return { apikey: key };
  return { apikey: key, Authorization: `Bearer ${key}` };
}
/**
 * Makes sure the public "transcripts" bucket exists. Returns an error message
 * for the user, or null on success.
 */
export async function ensurePublicBucket(
  projectUrl: string,
  serviceKey: string,
): Promise<string | null> {
  const base = `${normalizeProjectUrl(projectUrl)}/storage/v1/bucket`;
  const headers = { ...authHeaders(serviceKey), "Content-Type": "application/json" };
  const opts = { cache: "no-store" as const, signal: AbortSignal.timeout(15000) };

  let res: Response;
  try {
    res = await fetch(`${base}/${SUPABASE_BUCKET}`, { headers, ...opts });
  } catch {
    return "Could not reach the Supabase project. Check the Project URL.";
  }
  if (res.status === 401 || res.status === 403) {
    return "Supabase did not accept the secret key. Copy it again from API Keys → Secret keys.";
  }

  if (res.ok) {
    const bucket = (await res.json()) as { public?: boolean };
    if (bucket.public) return null;
    const upd = await fetch(`${base}/${SUPABASE_BUCKET}`, {
      method: "PUT",
      headers,
      body: JSON.stringify({ public: true }),
      ...opts,
    });
    return upd.ok ? null : `Could not make the bucket public (HTTP ${upd.status}).`;
  }

  const created = await fetch(base, {
    method: "POST",
    headers,
    body: JSON.stringify({ id: SUPABASE_BUCKET, name: SUPABASE_BUCKET, public: true }),
    ...opts,
  });
  if (created.ok) return null;
  const detail = (await created.text().catch(() => "")).slice(0, 200);
  // An unknown sb_secret_ key reaches Storage without auth: "must have required property authorization".
  if (created.status === 401 || created.status === 403 || /authorization|jwt|signature/i.test(detail)) {
    return "Supabase did not accept the secret key. Copy it again from API Keys → Secret keys.";
  }
  return `Could not create the "${SUPABASE_BUCKET}" storage bucket (HTTP ${created.status}): ${detail}`;
}
