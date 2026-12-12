from __future__ import annotations

from src.db import current_backend
from src.storage import object_path, upload_supabase, write_local


def upload_to_storage(video_id: str, language: str, markdown_content: str) -> str:
    """
    Save a Markdown transcript to the active backend and return its URL:
    a /files/... path served by the web app (local), or the public URL of
    the file in the Supabase "transcripts" bucket.
    """
    rel = object_path(video_id, language)
    backend = current_backend()
    if backend.kind == "supabase":
        return upload_supabase(backend, rel, markdown_content)
    return write_local(rel, markdown_content)
