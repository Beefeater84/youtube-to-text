import type { PoolConfig } from "pg";

/**
 * pg config for a Supabase connection string. Supabase requires TLS but signs
 * with its own CA, and an `sslmode` in the URL would override our ssl object
 * (pg merges parsed URL params over the config), so it is stripped.
 */
export function toPgConfig(connectionString: string): PoolConfig {
  const url = new URL(connectionString);
  for (const p of ["sslmode", "sslcert", "sslkey", "sslrootcert", "uselibpqcompat"]) {
    url.searchParams.delete(p);
  }
  return {
    connectionString: url.toString(),
    ssl: { rejectUnauthorized: false },
    connectionTimeoutMillis: 15000,
  };
}
