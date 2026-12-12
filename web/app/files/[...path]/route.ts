import { readTranscriptFile } from "@/libs/storage";

export const dynamic = "force-dynamic";

/** Serves transcript .md files from the local transcripts volume. */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ path: string[] }> },
) {
  const { path } = await params;
  const content = await readTranscriptFile(path.join("/"));
  if (content === null) {
    return new Response("Not found", { status: 404 });
  }
  return new Response(content, {
    headers: { "Content-Type": "text/markdown; charset=utf-8" },
  });
}
