import "server-only";
import { getBackendConfig } from "@/libs/backend";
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
  const pool =
    backend.kind === "supabase"
      ? getPool(backend.dbUrl, true)
      : getPool(localDatabaseUrl(), false);
  const res = await pool.query(sql, params);
  return res.rows as T[];
}
