import { query } from "@/libs/db";
import type { Tag } from "../model/types";

/**
 * Fetches tags for the homepage sidebar "Browse by Topic" section.
 * Returns first N tags ordered by name.
 */
export async function getTopTags(limit: number = 5): Promise<Tag[]> {
  return query<Tag>(
    "select id, name, slug from public.tags order by name limit $1",
    [limit],
  );
}
