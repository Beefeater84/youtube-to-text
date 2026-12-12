import { query } from "@/libs/db";
import type { VideoGroup, TranscriptDashboardItem } from "../model/types";
import { groupTranscriptsToVideos } from "../lib/grouping";

/** Row shape consumed by groupTranscriptsToVideos. */
export const VIDEO_ROW_SELECT = `
  select t.youtube_video_id, t.title, t.slug, t.thumbnail_url, t.language,
         t.duration_seconds, t.created_at, t.markdown_url,
         case when c.id is null then null
              else json_build_object('title', c.title, 'slug', c.slug) end as channels
    from public.transcripts t
    left join public.channels c on c.id = t.channel_id`;

/**
 * Fetches a paginated list of completed transcripts grouped by video.
 * Used on the homepage main content area.
 */
export async function getLatestVideoGroups(
  page: number = 1,
  pageSize: number = 20,
): Promise<VideoGroup[]> {
  const rows = await query(
    `${VIDEO_ROW_SELECT}
      where t.status = 'done'
      order by t.created_at desc
      limit $1 offset $2`,
    [pageSize, (page - 1) * pageSize],
  );
  return groupTranscriptsToVideos(rows);
}

/** Count of completed transcripts (used for pagination). */
export async function getVideoGroupsTotalCount(): Promise<number> {
  const rows = await query<{ n: number }>(
    "select count(*) as n from public.transcripts where status = 'done'",
  );
  return rows[0]?.n ?? 0;
}

/** All transcript jobs for the dashboard, newest first. */
export async function getAllJobs(
  page: number = 1,
  pageSize: number = 20,
): Promise<TranscriptDashboardItem[]> {
  return query<TranscriptDashboardItem>(
    `select t.*, c.slug as channel_slug
       from public.transcripts t
       left join public.channels c on c.id = t.channel_id
      order by t.created_at desc
      limit $1 offset $2`,
    [pageSize, (page - 1) * pageSize],
  );
}

export async function getAllJobsCount(): Promise<number> {
  const rows = await query<{ n: number }>(
    "select count(*) as n from public.transcripts",
  );
  return rows[0]?.n ?? 0;
}
