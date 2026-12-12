import "server-only";
import { localQuery } from "@/libs/db";

export const OPENAI_KEY_SETTING = "openai_api_key";

// Settings always live in the local database, whatever the data backend is.

export async function getSetting(key: string): Promise<string | null> {
  const rows = await localQuery<{ value: string }>(
    "select value from public.settings where key = $1",
    [key],
  );
  return rows[0]?.value ?? null;
}

export async function setSetting(key: string, value: string): Promise<void> {
  await localQuery(
    `insert into public.settings (key, value, updated_at) values ($1, $2, now())
     on conflict (key) do update set value = excluded.value, updated_at = now()`,
    [key, value],
  );
}

export async function deleteSetting(key: string): Promise<void> {
  await localQuery("delete from public.settings where key = $1", [key]);
}

/** Shows only the start and end of a secret, e.g. "sk-pr…x9Qa". */
export function maskSecret(value: string): string {
  if (value.length <= 10) return "••••";
  return `${value.slice(0, 5)}…${value.slice(-4)}`;
}
