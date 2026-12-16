import { localQuery } from "@/libs/db";

export const dynamic = "force-dynamic";

/**
 * Container health check. Touches only the local database, so a wrong
 * Supabase password never turns health checks into failed logins.
 */
export async function GET() {
  await localQuery("select 1");
  return Response.json({ ok: true });
}
