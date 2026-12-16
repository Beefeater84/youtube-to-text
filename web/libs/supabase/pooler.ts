import "server-only";
import { Client } from "pg";

// Supabase regions. Each has a shared pooler on aws-0-… or aws-1-….
const REGIONS = [
  "us-east-1", "us-east-2", "us-west-1", "us-west-2", "ca-central-1",
  "eu-west-1", "eu-west-2", "eu-west-3", "eu-central-1", "eu-central-2", "eu-north-1",
  "ap-south-1", "ap-southeast-1", "ap-southeast-2", "ap-northeast-1", "ap-northeast-2",
  "ap-east-1", "sa-east-1",
];

export type PoolerResult =
  | { ok: true; dbUrl: string }
  | { ok: false; reason: "wrong_password" | "blocked" | "not_found" };

export function poolerUrl(host: string, ref: string, password: string): string {
  return `postgresql://postgres.${ref}:${encodeURIComponent(password)}@${host}:5432/postgres`;
}

type Probe = "ok" | "wrong_password" | "blocked" | "other";

/** Supabase refuses every connection for a while after many wrong passwords. */
export function isTemporarilyBlocked(err: unknown): boolean {
  return /ECIRCUITBREAKER|too many authentication failures/i.test(
    err instanceof Error ? err.message : String(err),
  );
}

async function probe(host: string, ref: string, password: string): Promise<Probe> {
  const client = new Client({
    host,
    port: 5432,
    user: `postgres.${ref}`,
    password,
    database: "postgres",
    ssl: { rejectUnauthorized: false },
    connectionTimeoutMillis: 10000,
  });
  client.on("error", () => {});
  try {
    await client.connect();
    return "ok";
  } catch (err) {
    // Wrong region answers "tenant/user not found"; right region with a
    // bad password answers 28P01.
    if (isTemporarilyBlocked(err)) return "blocked";
    return (err as { code?: string }).code === "28P01" ? "wrong_password" : "other";
  } finally {
    await client.end().catch(() => {});
  }
}

/**
 * Finds the Session pooler of a project by trying every region (in parallel,
 * a few seconds). The user only needs to know the project and its password.
 */
export async function findPoolerUrl(ref: string, password: string): Promise<PoolerResult> {
  const hosts = REGIONS.flatMap((r) => [
    `aws-0-${r}.pooler.supabase.com`,
    `aws-1-${r}.pooler.supabase.com`,
  ]);
  const results = await Promise.all(
    hosts.map(async (host) => ({ host, result: await probe(host, ref, password) })),
  );
  const found = results.find((r) => r.result === "ok");
  if (found) return { ok: true, dbUrl: poolerUrl(found.host, ref, password) };
  if (results.some((r) => r.result === "wrong_password")) {
    return { ok: false, reason: "wrong_password" };
  }
  if (results.some((r) => r.result === "blocked")) return { ok: false, reason: "blocked" };
  return { ok: false, reason: "not_found" };
}
