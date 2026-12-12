export interface StoredSupabase {
  projectUrl: string;
  serviceKey: string;
  dbUrl: string;
}

export interface SupabaseInput {
  ref: string;
  projectUrl: string;
  serviceKey: string;
  /** A ready connection string (pasted pooler string, or the stored one). */
  dbUrl: string | null;
  /** Database password to find the pooler with, when dbUrl is null. */
  password: string | null;
}

export type SupabaseInputResult =
  | { ok: true; value: SupabaseInput }
  | { ok: false; message: string };

/**
 * Finds the project ref in whatever the user pasted: the project URL, the
 * dashboard page address, a connection string, or the bare ref.
 */
export function extractProjectRef(text: string): string | null {
  const s = text.trim().toLowerCase();
  const patterns = [
    /^([a-z0-9]{20})$/,
    /(?:^|\/\/)([a-z0-9]{20})\.supabase\.(?:co|in)/,
    /\/project\/([a-z0-9]{20})(?:[/?#]|$)/,
    /postgres\.([a-z0-9]{20})[:@]/,
    /@db\.([a-z0-9]{20})\.supabase\.co/,
  ];
  for (const p of patterns) {
    const m = s.match(p);
    if (m) return m[1];
  }
  return null;
}

/**
 * Checks the Supabase form: project (link or ref), secret key, database
 * password. Empty key / password fall back to the stored ones.
 */
export function parseSupabaseInput(
  raw: { project: string; serviceKey: string; password: string },
  stored: StoredSupabase | null,
): SupabaseInputResult {
  const passwordField = raw.password.trim();
  const pastedConnString = /^postgres(ql)?:\/\//i.test(passwordField) ? passwordField : null;

  const ref =
    extractProjectRef(raw.project) ??
    (pastedConnString ? extractProjectRef(pastedConnString) : null) ??
    (raw.project.trim() ? null : stored ? extractProjectRef(stored.projectUrl) : null);
  if (!ref) {
    return {
      ok: false,
      message: raw.project.trim()
        ? "Could not recognise the project. Open your project on supabase.com and copy the address from the browser bar."
        : "Paste the link to your Supabase project.",
    };
  }
  const sameProject = stored ? extractProjectRef(stored.projectUrl) === ref : false;

  const serviceKey = raw.serviceKey.trim() || (sameProject ? stored!.serviceKey : "");
  if (!serviceKey) return { ok: false, message: "Paste the secret key." };
  if (serviceKey.startsWith("sb_publishable_")) {
    return { ok: false, message: "That is the publishable key. Copy the secret key instead." };
  }

  let dbUrl: string | null = null;
  let password: string | null = null;
  if (pastedConnString) {
    let url: URL;
    try {
      url = new URL(pastedConnString);
    } catch {
      return { ok: false, message: "Type the database password (not the connection string)." };
    }
    const pw = decodeURIComponent(url.password);
    if (!pw || pw === "[YOUR-PASSWORD]") {
      return { ok: false, message: "Type the database password." };
    }
    if (url.hostname.endsWith(".pooler.supabase.com")) dbUrl = pastedConnString;
    else password = pw;
  } else if (passwordField) {
    password = passwordField;
  } else if (sameProject) {
    dbUrl = stored!.dbUrl;
  } else {
    return { ok: false, message: "Type the database password." };
  }

  return {
    ok: true,
    value: { ref, projectUrl: `https://${ref}.supabase.co`, serviceKey, dbUrl, password },
  };
}
