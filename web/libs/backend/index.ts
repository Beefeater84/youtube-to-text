import "server-only";
import { localQuery } from "@/libs/db/pools";

export const BACKEND_SETTING = "storage_backend";
export const SUPABASE_URL_SETTING = "supabase_url";
export const SUPABASE_KEY_SETTING = "supabase_service_key";
export const SUPABASE_DB_URL_SETTING = "supabase_db_url";

export type BackendConfig =
  | { kind: "local" }
  | { kind: "supabase"; projectUrl: string; serviceKey: string; dbUrl: string };

export interface SupabaseCredentials {
  projectUrl: string;
  serviceKey: string;
  dbUrl: string;
}

const CACHE_MS = 2000;
let cached: { at: number; value: BackendConfig } | null = null;

/** Reads the Supabase credentials stored in the local settings table. */
export async function getSupabaseCredentials(): Promise<SupabaseCredentials | null> {
  const rows = await localQuery<{ key: string; value: string }>(
    "select key, value from public.settings where key = any($1)",
    [[SUPABASE_URL_SETTING, SUPABASE_KEY_SETTING, SUPABASE_DB_URL_SETTING]],
  );
  const map = new Map(rows.map((r) => [r.key, r.value]));
  const projectUrl = map.get(SUPABASE_URL_SETTING);
  const serviceKey = map.get(SUPABASE_KEY_SETTING);
  const dbUrl = map.get(SUPABASE_DB_URL_SETTING);
  if (!projectUrl || !serviceKey || !dbUrl) return null;
  return { projectUrl, serviceKey, dbUrl };
}

/**
 * Which backend holds transcripts right now. Settings always live in the
 * local database, so this never depends on Supabase being reachable.
 */
export async function getBackendConfig(): Promise<BackendConfig> {
  if (cached && Date.now() - cached.at < CACHE_MS) return cached.value;

  const rows = await localQuery<{ value: string }>(
    "select value from public.settings where key = $1",
    [BACKEND_SETTING],
  );
  let value: BackendConfig = { kind: "local" };
  if (rows[0]?.value === "supabase") {
    const creds = await getSupabaseCredentials();
    if (creds) value = { kind: "supabase", ...creds };
  }
  cached = { at: Date.now(), value };
  return value;
}

/** Call after changing backend settings so the next request sees them. */
export function invalidateBackendCache(): void {
  cached = null;
}
