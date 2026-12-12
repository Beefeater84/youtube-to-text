import { cache } from "react";
import { query } from "@/libs/db";
import { readTranscriptFile } from "@/libs/storage";
import type { LanguageVersion, TranscriptWithChannel } from "../model/types";

const TRANSCRIPT_WITH_CHANNEL_SELECT = `
  select t.*, to_jsonb(c.*) as channels
    from public.transcripts t
    left join public.channels c on c.id = t.channel_id`;

/** Fetches a single done transcript by slug with joined channel data. */
export async function getTranscriptBySlug(
  slug: string,
): Promise<TranscriptWithChannel | null> {
  const rows = await query<TranscriptWithChannel>(
    `${TRANSCRIPT_WITH_CHANNEL_SELECT}
      where t.slug = $1 and t.status = 'done'`,
    [slug],
  );
  return rows[0] ?? null;
}

/** Reads the transcript Markdown from local storage (markdown_url = /files/...). */
export async function fetchTranscriptMarkdown(
  url: string,
): Promise<string | null> {
  return readTranscriptFile(url);
}

async function getLanguageVersions(videoId: string): Promise<LanguageVersion[]> {
  const siblings = await query<LanguageVersion>(
    `select language, slug from public.transcripts
      where youtube_video_id = $1 and status = 'done'
      order by language`,
    [videoId],
  );
  return siblings.sort((a, b) =>
    a.language === "en" ? -1 : b.language === "en" ? 1 : 0,
  );
}

/**
 * Loads the transcript and all its language siblings by channel + transcript slug.
 * Cached per-request via React `cache` so generateMetadata and the page
 * component share the result without duplicate DB calls.
 */
export const getTranscriptPageDataByChannelAndSlug = cache(
  async (channelSlug: string, transcriptSlug: string) => {
    const transcript = await getTranscriptBySlug(transcriptSlug);
    if (!transcript || transcript.channels?.slug !== channelSlug) {
      return { transcript: null, languages: [] as LanguageVersion[] };
    }
    const languages = await getLanguageVersions(transcript.youtube_video_id);
    return { transcript, languages };
  },
);
