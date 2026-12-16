"use server";

import { revalidatePath } from "next/cache";
import {
  BACKEND_SETTING,
  SUPABASE_DB_URL_SETTING,
  SUPABASE_KEY_SETTING,
  SUPABASE_URL_SETTING,
  getBackendConfig,
  getSupabaseCredentials,
  invalidateBackendCache,
  type SupabaseCredentials,
} from "@/libs/backend";
import { deleteSetting, setSetting } from "@/libs/settings";
import { BLOCKED_MESSAGE, prepareSupabaseDatabase } from "@/libs/supabase/database";
import { findPoolerUrl } from "@/libs/supabase/pooler";
import { ensurePublicBucket } from "@/libs/supabase/storage";
import { parseSupabaseInput } from "../lib/supabase-input";
import type { SettingsResult } from "./actions";

function refresh(): void {
  invalidateBackendCache();
  revalidatePath("/", "layout");
}

function fail(message: string): SettingsResult {
  console.warn("[settings] Supabase connect failed:", message);
  return { success: false, message };
}

/** Checks the storage bucket and the database; returns an error or null. */
async function verify(creds: SupabaseCredentials): Promise<string | null> {
  const bucketError = await ensurePublicBucket(creds.projectUrl, creds.serviceKey);
  if (bucketError) return bucketError;
  return prepareSupabaseDatabase(creds.dbUrl);
}

/** Server Action: connects a Supabase project and switches to it. */
export async function saveSupabaseSettings(
  _prev: SettingsResult | null,
  formData: FormData,
): Promise<SettingsResult> {
  try {
    const parsed = parseSupabaseInput(
      {
        project: String(formData.get("supabase_project") ?? ""),
        serviceKey: String(formData.get("supabase_service_key") ?? ""),
        password: String(formData.get("supabase_password") ?? ""),
      },
      await getSupabaseCredentials(),
    );
    if (!parsed.ok) return fail(parsed.message);
    const input = parsed.value;

    // Check the key first: it is quick and needs no password.
    const bucketError = await ensurePublicBucket(input.projectUrl, input.serviceKey);
    if (bucketError) return fail(bucketError);

    let dbUrl = input.dbUrl;
    if (!dbUrl) {
      const found = await findPoolerUrl(input.ref, input.password ?? "");
      if (!found.ok) {
        return fail(
          found.reason === "wrong_password"
            ? "The database password is wrong. You can set a new one in Supabase: Project Settings → Database → Reset database password."
            : found.reason === "blocked"
              ? BLOCKED_MESSAGE
              : "Could not find the database of this project. Check that the project is running (not paused) on supabase.com.",
        );
      }
      dbUrl = found.dbUrl;
    }

    const dbError = await prepareSupabaseDatabase(dbUrl);
    if (dbError) return fail(dbError);

    await setSetting(SUPABASE_URL_SETTING, input.projectUrl);
    await setSetting(SUPABASE_KEY_SETTING, input.serviceKey);
    await setSetting(SUPABASE_DB_URL_SETTING, dbUrl);
    await setSetting(BACKEND_SETTING, "supabase");
    refresh();
    return {
      success: true,
      message: "Connected! New transcripts are saved to Supabase and can be read from any computer.",
    };
  } catch (err) {
    console.error("[settings] Supabase connect crashed:", err);
    return fail("Something went wrong while connecting. Try again in a minute.");
  }
}

/** Server Action: switches back to Supabase with the stored credentials. */
export async function switchToSupabase(): Promise<SettingsResult> {
  const creds = await getSupabaseCredentials();
  if (!creds) return { success: false, message: "Connect a Supabase project first." };
  const error = await verify(creds);
  if (error) return fail(error);
  await setSetting(BACKEND_SETTING, "supabase");
  refresh();
  return { success: true, message: "Switched to Supabase." };
}

/** Server Action: goes back to the local database and files. */
export async function switchToLocal(): Promise<SettingsResult> {
  await setSetting(BACKEND_SETTING, "local");
  refresh();
  return { success: true, message: "Switched to this computer. Supabase data is kept there." };
}

/** Server Action: deletes stored Supabase credentials (only while local). */
export async function forgetSupabase(): Promise<SettingsResult> {
  if ((await getBackendConfig()).kind === "supabase") {
    return { success: false, message: "Switch to this computer first." };
  }
  await deleteSetting(SUPABASE_URL_SETTING);
  await deleteSetting(SUPABASE_KEY_SETTING);
  await deleteSetting(SUPABASE_DB_URL_SETTING);
  refresh();
  return { success: true, message: "Supabase details removed from this computer." };
}
