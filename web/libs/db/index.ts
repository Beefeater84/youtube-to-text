import "server-only";
import { Pool, types } from "pg";

// Return timestamptz as ISO strings (the UI expects strings, like Supabase gave).
types.setTypeParser(types.builtins.TIMESTAMPTZ, (v) => new Date(v).toISOString());
// count(*) comes back as bigint; it always fits in a JS number here.
types.setTypeParser(types.builtins.INT8, (v) => parseInt(v, 10));

const globalForDb = globalThis as unknown as { __pgPool?: Pool };

function getPool(): Pool {
  if (!globalForDb.__pgPool) {
    const connectionString = process.env.DATABASE_URL;
    if (!connectionString) {
      throw new Error("DATABASE_URL is not set. Start the app with docker compose.");
    }
    globalForDb.__pgPool = new Pool({ connectionString, max: 5 });
  }
  return globalForDb.__pgPool;
}

/** Run a parameterized query and return its rows. */
export async function query<T = Record<string, unknown>>(
  sql: string,
  params: unknown[] = [],
): Promise<T[]> {
  const res = await getPool().query(sql, params);
  return res.rows as T[];
}
