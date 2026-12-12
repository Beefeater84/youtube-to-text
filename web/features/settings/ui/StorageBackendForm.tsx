"use client";

import { useActionState, useState } from "react";
import { SecretInput } from "@/shared/ui";
import {
  forgetSupabase,
  saveSupabaseSettings,
  switchToLocal,
  switchToSupabase,
} from "../api/storage-actions";
import type { SettingsResult } from "../api/actions";
import { extractProjectRef } from "../lib/supabase-input";

export interface StoredSupabaseView {
  projectUrl: string;
  maskedKey: string;
}

interface StorageBackendFormProps {
  backend: "local" | "supabase";
  stored: StoredSupabaseView | null;
}

const inputClass =
  "w-full border-2 border-ink bg-paper px-4 py-2.5 font-label text-[0.85rem] outline-none placeholder:text-ink-ghost focus:shadow-[2px_2px_0_#0a0a0a]";
const labelClass = "mb-1 block font-body text-[0.9rem] font-bold";
const hintClass = "mb-2 font-body text-[0.8rem] leading-relaxed text-ink-muted";
const linkClass = "underline underline-offset-2 hover:text-ink";
const primaryButton =
  "cursor-pointer border-2 border-ink bg-ink px-6 py-2.5 font-body text-[0.85rem] font-bold text-paper transition-[background-color,color] duration-150 hover:bg-paper hover:text-ink disabled:cursor-not-allowed disabled:opacity-50";
const secondaryButton =
  "cursor-pointer border-2 border-ink px-6 py-2.5 font-body text-[0.85rem] transition-[background-color,color] duration-150 hover:bg-ink hover:text-paper disabled:cursor-not-allowed disabled:opacity-50";

function switchOption(active: boolean): string {
  return active
    ? "cursor-default bg-ink px-4 py-3 text-left font-body text-[0.9rem] text-paper"
    : "cursor-pointer bg-paper px-4 py-3 text-left font-body text-[0.9rem] text-ink transition-colors hover:bg-ink/10 disabled:cursor-wait";
}

function Message({ state }: { state: SettingsResult | null }) {
  if (!state) return null;
  return (
    <p
      role="status"
      className={
        state.success
          ? "border-2 border-ink px-4 py-3 font-body text-[0.85rem] text-ink"
          : "border-2 border-ink bg-ink px-4 py-3 font-body text-[0.85rem] text-paper"
      }
    >
      {state.message}
    </p>
  );
}

/** Settings card: keep data on this computer or connect a Supabase project. */
export function StorageBackendForm({ backend, stored }: StorageBackendFormProps) {
  const [saveState, saveAction, saving] = useActionState(saveSupabaseSettings, null);
  const [toSupaState, toSupaAction, switchingToSupa] = useActionState(switchToSupabase, null);
  const [toLocalState, toLocalAction, switchingToLocal] = useActionState(switchToLocal, null);
  const [forgetState, forgetAction, forgetting] = useActionState(forgetSupabase, null);

  // Controlled fields: React resets uncontrolled ones after every submit,
  // which would wipe what the user typed when the check fails.
  const [project, setProject] = useState(stored?.projectUrl ?? "");
  const [serviceKey, setServiceKey] = useState("");
  const [password, setPassword] = useState("");
  const [clearedFor, setClearedFor] = useState<SettingsResult | null>(null);
  if (saveState?.success && clearedFor !== saveState) {
    // Saved: secrets now live on the server, empty the inputs.
    setClearedFor(saveState);
    setServiceKey("");
    setPassword("");
  }

  const isSupabase = backend === "supabase";
  const storedRef = stored ? extractProjectRef(stored.projectUrl) : null;
  // Links go straight to the right page once we know the project.
  const ref = extractProjectRef(project) ?? "_";
  const apiKeysUrl = `https://supabase.com/dashboard/project/${ref}/settings/api-keys`;
  const passwordUrl = `https://supabase.com/dashboard/project/${ref}/database/settings`;

  return (
    <div className="relative border-3 border-ink bg-surface px-6 py-6">
      <div className="mb-1 inline-block border border-ink bg-ink px-2 py-0.5 font-label text-[0.6rem] uppercase tracking-[0.15em] text-paper">
        Where transcripts are stored
      </div>

      {stored ? (
        <>
          {/* Two-way switch: the Supabase connection is remembered. */}
          <div
            role="radiogroup"
            aria-label="Where transcripts are stored"
            className="mt-4 grid grid-cols-1 border-2 border-ink sm:grid-cols-2"
          >
            <form action={toLocalAction} className="contents">
              <button
                type="submit"
                role="radio"
                aria-checked={!isSupabase}
                disabled={!isSupabase || switchingToLocal}
                className={switchOption(!isSupabase)}
              >
                <span className="block font-bold">
                  {switchingToLocal ? "Switching…" : "This computer"}
                </span>
                <span className="block text-[0.75rem] opacity-80">only here</span>
              </button>
            </form>
            <form action={toSupaAction} className="contents">
              <button
                type="submit"
                role="radio"
                aria-checked={isSupabase}
                disabled={isSupabase || switchingToSupa}
                className={switchOption(isSupabase)}
              >
                <span className="block font-bold">
                  {switchingToSupa ? "Connecting…" : "Supabase"}
                </span>
                <span className="block text-[0.75rem] opacity-80">
                  readable from any computer · {storedRef}
                </span>
              </button>
            </form>
          </div>
          <p className={`mt-2 ${hintClass}`}>
            Each place keeps its own transcripts. Switch back any time: nothing is deleted.
          </p>
          <div className="mt-3 space-y-2">
            {!isSupabase && <Message state={toLocalState} />}
            {(isSupabase || !toSupaState?.success) && <Message state={toSupaState} />}
            <Message state={forgetState} />
          </div>
        </>
      ) : (
        <p className="mt-4 font-body text-[0.95rem]">
          Now: <b>on this computer only</b>
        </p>
      )}

      <hr className="rule-thin my-6" />

      <details open={!stored} className="group">
        {stored && (
          <summary className="cursor-pointer font-body text-[0.85rem] underline underline-offset-2">
            Change the Supabase project or its password
          </summary>
        )}

      {!stored && (
        <p className="font-body text-[0.95rem] font-bold">Read your transcripts from any computer</p>
      )}
      {!stored && (
        <p className={`mt-1 ${hintClass}`}>
          Connect a free{" "}
          <a href="https://supabase.com/dashboard/new" target="_blank" rel="noreferrer" className={linkClass}>
            Supabase
          </a>{" "}
          project. Sign in there, press <b>New project</b>, choose a database
          password and write it down. Then fill in three fields below.
        </p>
      )}

      <form action={saveAction} className="mt-4 space-y-5">
        <div>
          <label htmlFor="supabase_project" className={labelClass}>
            1. Project link
          </label>
          <p className={hintClass}>
            Open your project on supabase.com and copy the address from the
            browser bar.
          </p>
          <input
            id="supabase_project"
            name="supabase_project"
            type="text"
            autoComplete="off"
            spellCheck={false}
            value={project}
            onChange={(e) => setProject(e.target.value)}
            placeholder="https://supabase.com/dashboard/project/abcdefghijklmnopqrst"
            className={inputClass}
          />
        </div>

        <div>
          <label htmlFor="supabase_service_key" className={labelClass}>
            2. Secret key
          </label>
          <p className={hintClass}>
            Open{" "}
            <a href={apiKeysUrl} target="_blank" rel="noreferrer" className={linkClass}>
              API Keys
            </a>{" "}
            and copy the key under <b>Secret keys</b> (it starts with sb_secret_).
            {stored && ` Saved: ${stored.maskedKey}. Leave empty to keep it.`}
          </p>
          <SecretInput
            id="supabase_service_key"
            name="supabase_service_key"
            autoComplete="off"
            value={serviceKey}
            onChange={(e) => setServiceKey(e.target.value)}
            placeholder="sb_secret_…"
            className={inputClass}
          />
        </div>

        <div>
          <label htmlFor="supabase_password" className={labelClass}>
            3. Database password
          </label>
          <p className={hintClass}>
            The one you chose when you created the project. Forgot it?{" "}
            <a href={passwordUrl} target="_blank" rel="noreferrer" className={linkClass}>
              Set a new one
            </a>
            .{stored && " Leave empty to keep the saved one."}
          </p>
          <SecretInput
            id="supabase_password"
            name="supabase_password"
            autoComplete="off"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className={inputClass}
          />
        </div>

        <Message state={saveState} />

        <button type="submit" disabled={saving} className={primaryButton}>
          {saving ? "Connecting… (up to 30 seconds)" : stored ? "Save and use Supabase" : "Connect"}
        </button>
      </form>

      {stored && !isSupabase && (
        <form action={forgetAction} className="mt-4">
          <button type="submit" disabled={forgetting} className={secondaryButton}>
            Forget this Supabase project
          </button>
        </form>
      )}
      </details>

      <p className="mt-5 font-body text-[0.75rem] leading-relaxed text-ink-muted">
        Transcripts already made stay where they were made. These details are
        kept only on this computer.
      </p>
    </div>
  );
}
