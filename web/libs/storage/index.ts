import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";

/** Directory shared with the worker through a Docker volume. */
export const TRANSCRIPTS_DIR = process.env.TRANSCRIPTS_DIR ?? "/data/transcripts";
export const FILES_PREFIX = "/files/";

/**
 * Resolves a /files/... URL (as stored in transcripts.markdown_url) to a path
 * inside TRANSCRIPTS_DIR. Returns null for anything that escapes the directory.
 */
export function resolveTranscriptPath(urlOrRel: string): string | null {
  const rel = urlOrRel.startsWith(FILES_PREFIX)
    ? urlOrRel.slice(FILES_PREFIX.length)
    : urlOrRel.replace(/^\/+/, "");
  const root = path.resolve(TRANSCRIPTS_DIR);
  const full = path.resolve(root, rel);
  if (full !== root && !full.startsWith(root + path.sep)) return null;
  if (!full.endsWith(".md")) return null;
  return full;
}

/** Reads a transcript .md file from local storage. */
export async function readTranscriptFile(urlOrRel: string): Promise<string | null> {
  const full = resolveTranscriptPath(urlOrRel);
  if (!full) return null;
  try {
    return await readFile(full, "utf-8");
  } catch {
    return null;
  }
}

/**
 * Reads a transcript by its markdown_url: a local /files/... path, or the
 * public https:// URL of a file in Supabase Storage.
 */
export async function readTranscript(markdownUrl: string): Promise<string | null> {
  if (/^https:\/\//i.test(markdownUrl)) {
    try {
      const res = await fetch(markdownUrl, {
        cache: "no-store",
        signal: AbortSignal.timeout(15000),
      });
      return res.ok ? await res.text() : null;
    } catch {
      return null;
    }
  }
  return readTranscriptFile(markdownUrl);
}
