import "server-only";
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { Client } from "pg";
import { toPgConfig } from "./pg-config";
import { isTemporarilyBlocked } from "./pooler";

export const BLOCKED_MESSAGE =
  "Supabase has paused connections after too many wrong passwords. Wait a few minutes and try again.";

function schemaPath(): string | null {
  const candidates = [
    process.env.SCHEMA_FILE,
    "/app/db/schema.sql",
    path.resolve(process.cwd(), "../db/schema.sql"),
    path.resolve(process.cwd(), "db/schema.sql"),
  ].filter((p): p is string => Boolean(p));
  return candidates.find((p) => existsSync(p)) ?? null;
}

/** Turns a pg connection error into a sentence a non-developer can act on. */
export function describeDbError(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err);
  const code = (err as { code?: string } | null)?.code;
  if (isTemporarilyBlocked(err)) return BLOCKED_MESSAGE;
  if (code === "28P01" || /password authentication failed/i.test(msg)) {
    return "The saved database password no longer works. Type the current one under \"Change the Supabase project or its password\".";
  }
  if (code === "ENOTFOUND" || code === "EAI_AGAIN") {
    return "The database host was not found. Copy the connection string again from Supabase.";
  }
  if (code === "ENETUNREACH" || code === "EHOSTUNREACH" || /ENETUNREACH|IPv6/i.test(msg)) {
    return "Could not reach the database. Use the \"Session pooler\" connection string (the direct one needs IPv6).";
  }
  if (/timeout/i.test(msg)) {
    return "The database did not answer in time. Check the connection string and your internet.";
  }
  return `Could not connect to the Supabase database: ${msg}`;
}

/**
 * Connects to the Supabase database and applies db/schema.sql (idempotent).
 * Returns an error message for the user, or null on success.
 */
export async function prepareSupabaseDatabase(dbUrl: string): Promise<string | null> {
  const file = schemaPath();
  if (!file) return "The database schema file (db/schema.sql) is missing from the app.";
  const sql = await readFile(file, "utf-8");

  const client = new Client(toPgConfig(dbUrl));
  client.on("error", () => {});
  try {
    await client.connect();
    await client.query(sql);
    return null;
  } catch (err) {
    return describeDbError(err);
  } finally {
    await client.end().catch(() => {});
  }
}
