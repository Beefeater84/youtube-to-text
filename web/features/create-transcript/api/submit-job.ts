"use server";

import { revalidatePath } from "next/cache";
import { query } from "@/libs/db";

interface SubmitResult {
  success: boolean;
  error?: string;
}

const ACTIVE_STATUSES = ["done", "processing", "queued", "waiting_dependency", "pending"];

/**
 * Server Action: checks for duplicates, re-queues failed records, and inserts
 * new transcript records per requested language.
 * Called from CreateTranscriptForm on the /dashboard page.
 */
export async function submitTranscriptJob(
  videoId: string,
  languages: string[],
): Promise<SubmitResult> {
  if (!/^[a-zA-Z0-9_-]{11}$/.test(videoId)) {
    return { success: false, error: "Invalid YouTube video ID." };
  }
  if (languages.length === 0 || languages.some((l) => !/^[a-z]{2,3}(-[A-Za-z]{2,4})?$/.test(l))) {
    return { success: false, error: "Invalid language selection." };
  }

  try {
    const existing = await query<{ id: string; language: string; status: string }>(
      `select id, language, status from public.transcripts
        where youtube_video_id = $1 and language = any($2::text[])`,
      [videoId, languages],
    );

    const existingLangs = new Set(existing.map((row) => row.language));
    const staleIds = existing
      .filter((row) => !ACTIVE_STATUSES.includes(row.status))
      .map((row) => row.id);

    if (staleIds.length > 0) {
      await query(
        `update public.transcripts
            set status = 'pending', started_at = null, retry_count = 0, error_message = null
          where id = any($1::uuid[])`,
        [staleIds],
      );
    }

    for (const lang of languages.filter((l) => !existingLangs.has(l))) {
      await query(
        `insert into public.transcripts (youtube_video_id, title, slug, status, language)
         values ($1, $1, $2, 'pending', $3)
         on conflict do nothing`,
        [videoId, lang === "en" ? videoId : `${videoId}-${lang}`, lang],
      );
    }

    revalidatePath("/dashboard");
    return { success: true };
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    return { success: false, error: message };
  }
}
