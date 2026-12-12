import { query } from "@/libs/db";
import type { ChannelWithCount } from "../model/types";

/**
 * Fetches top channels sorted by number of completed transcripts.
 * Used on the homepage sidebar "Browse by Channel" section.
 */
export async function getTopChannels(
  limit: number = 5,
): Promise<ChannelWithCount[]> {
  return query<ChannelWithCount>(
    `select c.id, c.youtube_id, c.title, c.description, c.thumbnail_url, c.slug,
            count(t.id) as transcript_count
       from public.channels c
       join public.transcripts t on t.channel_id = c.id and t.status = 'done'
      group by c.id
      order by transcript_count desc, c.title
      limit $1`,
    [limit],
  );
}
