/**
 * After Supabase rejects a saved password, stop knocking with it.
 *
 * Every page that reads transcripts queries Supabase, so with an outdated
 * password each visit (and the container health check) is another failed
 * login. Supabase answers enough of those by blocking every connection for
 * a while, the new password included. So once a connection string fails to
 * log in, it is not tried again for PAUSE_MS. A different connection string
 * (new details saved in Settings) is tried at once.
 */
export const PAUSE_MS = 5 * 60_000;

export const PAUSED_MESSAGE =
  "Supabase did not accept the saved password. If you changed it, enter the new one in Settings.";

const globalForPause = globalThis as unknown as { __authPause?: Map<string, number> };

function pausedUntil(): Map<string, number> {
  if (!globalForPause.__authPause) globalForPause.__authPause = new Map();
  return globalForPause.__authPause;
}

/** Wrong password, or Supabase already blocking after too many of them. */
export function isLoginFailure(err: unknown): boolean {
  const e = err as { code?: string; message?: string } | null;
  if (!e) return false;
  if (e.code === "28P01") return true;
  return /password authentication failed|ECIRCUITBREAKER/i.test(e.message ?? "");
}

/** Throws instead of connecting while this connection string is paused. */
export function assertNotPaused(connectionString: string, now = Date.now()): void {
  const until = pausedUntil().get(connectionString);
  if (until === undefined) return;
  if (now < until) throw new Error(PAUSED_MESSAGE);
  pausedUntil().delete(connectionString);
}

/** Pauses the connection string if the error was a failed login. */
export function noteFailure(connectionString: string, err: unknown, now = Date.now()): void {
  if (isLoginFailure(err)) pausedUntil().set(connectionString, now + PAUSE_MS);
}
