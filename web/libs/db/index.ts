import "server-only";
import { getBackendConfig } from "@/libs/backend";
import { assertNotPaused, noteFailure } from "./auth-pause";
import { getPool, localDatabaseUrl, localQuery } from "./pools";

export { localQuery };

/**
 * Run a parameterized query against the active data backend (local Postgres
 * or Supabase, chosen on the Settings page) and return its rows.
 */
export async function query<T = Record<string, unknown>>(
  sql: string,
  params: unknown[] = [],
): Promise<T[]> {
  const backend = await getBackendConfig();
  if (backend.kind !== "supabase") {
    const res = await getPool(localDatabaseUrl(), false).query(sql, params);
    return res.rows as T[];
  }
  assertNotPaused(backend.dbUrl);
  try {
    const res = await getPool(backend.dbUrl, true).query(sql, params);
    return res.rows as T[];
  } catch (err) {
    noteFailure(backend.dbUrl, err);
    throw err;
  }
}
