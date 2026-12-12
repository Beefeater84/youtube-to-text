import type { Metadata } from "next";
import { OpenAiKeyForm, StorageBackendForm } from "@/features/settings";
import { getBackendConfig, getSupabaseCredentials } from "@/libs/backend";
import { OPENAI_KEY_SETTING, getSetting, maskSecret } from "@/libs/settings";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Settings — YouTube to Text",
};

/** Admin settings: the OpenAI API key and where transcripts are stored. */
export default async function SettingsPage() {
  const [key, backend, creds] = await Promise.all([
    getSetting(OPENAI_KEY_SETTING),
    getBackendConfig(),
    getSupabaseCredentials(),
  ]);

  return (
    <section className="mx-auto max-w-[960px] px-4 pb-12 pt-6 md:px-6">
      <h1 className="font-headline text-[clamp(1.5rem,4vw,2.2rem)] font-bold leading-tight">
        Settings
      </h1>
      <hr className="rule-double my-6" />
      <OpenAiKeyForm maskedKey={key ? maskSecret(key) : null} />
      <div className="mt-8" id="storage">
        <StorageBackendForm
          backend={backend.kind}
          stored={
            creds
              ? { projectUrl: creds.projectUrl, maskedKey: maskSecret(creds.serviceKey) }
              : null
          }
        />
      </div>
    </section>
  );
}
