import { query } from "@/libs/db";
import { type VideoGroup, groupTranscriptsToVideos } from "@/entities/transcript";
import { VIDEO_ROW_SELECT } from "@/entities/transcript/api/get-transcripts";

/**
 * Fetches paginated video groups for a specific channel.
 * Used on the channel detail page to list transcripts.
 */
export async function getChannelVideoGroups(
  channelId: string,
  page: number = 1,
  pageSize: number = 20,
): Promise<VideoGroup[]> {
  const rows = await query(
    `${VIDEO_ROW_SELECT}
      where t.status = 'done' and t.channel_id = $1
      order by t.created_at desc
      limit $2 offset $3`,
    [channelId, pageSize, (page - 1) * pageSize],
  );
  return groupTranscriptsToVideos(rows);
}

/** Count of completed transcripts for a channel (used for pagination). */
export async function getChannelVideoGroupsCount(
  channelId: string,
): Promise<number> {
  const rows = await query<{ n: number }>(
    `select count(*) as n from public.transcripts
      where status = 'done' and channel_id = $1`,
    [channelId],
  );
  return rows[0]?.n ?? 0;
}
