import "server-only";
import { Pool, types } from "pg";
import { toPgConfig } from "@/libs/supabase/pg-config";

// Return timestamptz as ISO strings (the UI expects strings, like Supabase gave).
types.setTypeParser(types.builtins.TIMESTAMPTZ, (v) => new Date(v).toISOString());
// count(*) comes back as bigint; it always fits in a JS number here.
types.setTypeParser(types.builtins.INT8, (v) => parseInt(v, 10));

const globalForDb = globalThis as unknown as { __pgPools?: Map<string, Pool> };

function pools(): Map<string, Pool> {
  if (!globalForDb.__pgPools) globalForDb.__pgPools = new Map();
  return globalForDb.__pgPools;
}

/** Connection string of the local Docker Postgres (always available). */
export function localDatabaseUrl(): string {
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error("DATABASE_URL is not set. Start the app with docker compose.");
  }
  return url;
}

/**
 * One pool per connection string. The local database connects as-is;
 * remote (Supabase) ones go through toPgConfig for TLS.
 */
export function getPool(connectionString: string, remote: boolean): Pool {
  const existing = pools().get(connectionString);
  if (existing) return existing;
  const pool = remote
    ? new Pool({ ...toPgConfig(connectionString), max: 5 })
    : new Pool({ connectionString, max: 5 });
  // A dropped idle connection must not crash the server.
  pool.on("error", (err) => console.error("[db] idle client error:", err.message));
  pools().set(connectionString, pool);
  return pool;
}

/** Query the local database: settings always live here. */
export async function localQuery<T = Record<string, unknown>>(
  sql: string,
  params: unknown[] = [],
): Promise<T[]> {
  const res = await getPool(localDatabaseUrl(), false).query(sql, params);
  return res.rows as T[];
}
