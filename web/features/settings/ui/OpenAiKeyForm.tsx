"use client";

import { useActionState } from "react";
import { SecretInput } from "@/shared/ui";
import { saveOpenAiKey, removeOpenAiKey } from "../api/actions";

interface OpenAiKeyFormProps {
  maskedKey: string | null;
}

/** Form on /settings for pasting, verifying and removing the OpenAI key. */
export function OpenAiKeyForm({ maskedKey }: OpenAiKeyFormProps) {
  const [state, formAction, pending] = useActionState(saveOpenAiKey, null);

  return (
    <div className="relative border-3 border-ink bg-surface px-6 py-6">
      <div className="mb-1 inline-block border border-ink bg-ink px-2 py-0.5 font-label text-[0.6rem] uppercase tracking-[0.15em] text-paper">
        OpenAI API Key
      </div>

      <p className="mt-3 font-body text-[0.85rem] leading-relaxed text-ink-muted">
        The key is used to clean up and translate transcripts. It is stored
        only on this computer. Get one at{" "}
        <a
          href="https://platform.openai.com/api-keys"
          target="_blank"
          rel="noreferrer"
          className="underline underline-offset-2 hover:text-ink"
        >
          platform.openai.com/api-keys
        </a>
        .
      </p>

      <p className="mt-4 font-label text-[0.75rem] uppercase tracking-[0.1em]">
        Status:{" "}
        {maskedKey ? (
          <span>
            set (<span className="normal-case">{maskedKey}</span>)
          </span>
        ) : (
          <span className="text-ink-muted">not set — transcription is paused</span>
        )}
      </p>

      <form action={formAction} className="mt-4 space-y-4">
        <div>
          <label
            htmlFor="openai_api_key"
            className="mb-2 block font-label text-[0.7rem] uppercase tracking-[0.1em] text-ink-muted"
          >
            {maskedKey ? "Replace key" : "Paste key"}
          </label>
          <SecretInput
            id="openai_api_key"
            name="openai_api_key"
            autoComplete="off"
            placeholder="sk-..."
            className="w-full border-2 border-ink bg-paper px-4 py-2.5 font-label text-[0.85rem] outline-none placeholder:text-ink-ghost focus:shadow-[2px_2px_0_#0a0a0a]"
          />
        </div>

        {state && (
          <p
            role="status"
            className={`font-label text-[0.75rem] ${state.success ? "text-ink" : "text-ink-muted"}`}
          >
            {state.message}
          </p>
        )}

        <div className="flex flex-wrap gap-3">
          <button
            type="submit"
            disabled={pending}
            className="cursor-pointer border-2 border-ink bg-ink px-6 py-2.5 font-body text-[0.85rem] font-bold text-paper transition-[background-color,color] duration-150 hover:bg-paper hover:text-ink disabled:cursor-not-allowed disabled:opacity-50"
          >
            {pending ? "Checking…" : "Save key"}
          </button>
          {maskedKey && (
            <button
              type="submit"
              formAction={removeOpenAiKey}
              className="cursor-pointer border-2 border-ink px-6 py-2.5 font-body text-[0.85rem] transition-[background-color,color] duration-150 hover:bg-ink hover:text-paper"
            >
              Remove key
            </button>
          )}
        </div>
      </form>
    </div>
  );
}
