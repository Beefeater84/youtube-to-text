"use server";

import { revalidatePath } from "next/cache";
import {
  OPENAI_KEY_SETTING,
  deleteSetting,
  setSetting,
} from "@/libs/settings";

export interface SettingsResult {
  success: boolean;
  message: string;
}

/** Checks the key against OpenAI. Returns an error message or null if valid. */
async function verifyOpenAiKey(key: string): Promise<string | null> {
  try {
    const res = await fetch("https://api.openai.com/v1/models", {
      headers: { Authorization: `Bearer ${key}` },
      cache: "no-store",
      signal: AbortSignal.timeout(15000),
    });
    if (res.ok) return null;
    if (res.status === 401) return "OpenAI rejected this key. Check that you copied it fully.";
    if (res.status === 429) return "OpenAI says this account has no credit or hit a rate limit. Add billing at platform.openai.com.";
    return `OpenAI returned an error (HTTP ${res.status}).`;
  } catch {
    return "Could not reach OpenAI. Check the internet connection.";
  }
}

/** Server Action: validates and saves the OpenAI API key. */
export async function saveOpenAiKey(
  _prev: SettingsResult | null,
  formData: FormData,
): Promise<SettingsResult> {
  const key = String(formData.get("openai_api_key") ?? "").trim();
  if (!key) {
    return { success: false, message: "Paste your OpenAI API key first." };
  }
  if (!key.startsWith("sk-")) {
    return { success: false, message: "OpenAI keys start with \"sk-\"." };
  }

  const error = await verifyOpenAiKey(key);
  if (error) return { success: false, message: error };

  await setSetting(OPENAI_KEY_SETTING, key);
  revalidatePath("/settings");
  revalidatePath("/dashboard");
  return { success: true, message: "Key saved and verified. You can transcribe videos now." };
}

/** Server Action: removes the stored OpenAI key. */
export async function removeOpenAiKey(): Promise<void> {
  await deleteSetting(OPENAI_KEY_SETTING);
  revalidatePath("/settings");
  revalidatePath("/dashboard");
}
