import { query } from "@/libs/db";
import type { ChannelWithCount } from "../model/types";

/**
 * Fetches a single channel by its URL slug, including the count of
 * completed transcripts. Used on the channel detail page (/channels/[slug]).
 */
export async function getChannelBySlug(
  slug: string,
): Promise<ChannelWithCount | null> {
  const rows = await query<ChannelWithCount>(
    `select c.id, c.youtube_id, c.title, c.description, c.thumbnail_url, c.slug,
            count(t.id) as transcript_count
       from public.channels c
       join public.transcripts t on t.channel_id = c.id and t.status = 'done'
      where c.slug = $1
      group by c.id`,
    [slug],
  );
  return rows[0] ?? null;
}
