"""Transcript files: the local volume or a public Supabase Storage bucket."""

from __future__ import annotations

import os
import urllib.error
import urllib.request
from urllib.parse import quote

from src import config
from src.backend import SUPABASE_BUCKET, Backend


def object_path(video_id: str, language: str) -> str:
    """Path convention: {shard}/{videoId}/{lang}.md, shard = first 2 chars of videoId."""
    return f"{video_id[:2]}/{video_id}/{language}.md"


def write_local(rel: str, content: str) -> str:
    path = os.path.join(config.TRANSCRIPTS_DIR, *rel.split("/"))
    os.makedirs(os.path.dirname(path), exist_ok=True)
    tmp = path + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        f.write(content)
    os.replace(tmp, path)
    return f"{config.TRANSCRIPTS_URL_PREFIX}/{rel}"


def upload_supabase(backend: Backend, rel: str, content: str) -> str:
    """Upload (overwrite) a file in the public bucket and return its public URL."""
    base = (backend.supabase_url or "").rstrip("/")
    key = backend.service_key or ""
    rel_q = quote(rel)
    req = urllib.request.Request(
        f"{base}/storage/v1/object/{SUPABASE_BUCKET}/{rel_q}",
        data=content.encode("utf-8"),
        method="POST",
        headers={
            **auth_headers(key),
            "Content-Type": "text/markdown; charset=utf-8",
            "x-upsert": "true",
            "cache-control": "max-age=300",
        },
    )
    try:
        with urllib.request.urlopen(req, timeout=60) as res:
            res.read()
    except urllib.error.HTTPError as e:
        body = e.read().decode("utf-8", "replace")[:300]
        raise RuntimeError(f"Supabase Storage upload failed (HTTP {e.code}): {body}") from e
    return f"{base}/storage/v1/object/public/{SUPABASE_BUCKET}/{rel_q}"


def read_markdown(markdown_url: str) -> str:
    """Read a transcript by its markdown_url: https:// (Supabase) or /files/... (local)."""
    if markdown_url.startswith(("https://", "http://")):
        with urllib.request.urlopen(markdown_url, timeout=60) as res:
            return res.read().decode("utf-8")
    prefix = config.TRANSCRIPTS_URL_PREFIX.rstrip("/") + "/"
    rel = markdown_url.split(prefix, 1)[-1] if prefix in markdown_url else markdown_url.lstrip("/")
    path = os.path.join(config.TRANSCRIPTS_DIR, *rel.split("/"))
    with open(path, encoding="utf-8") as f:
        return f.read()


def auth_headers(key: str) -> dict[str, str]:
    """New keys (sb_secret_...) are not JWTs and go only in the apikey header;
    legacy service_role JWTs also go in Authorization."""
    if key.startswith("sb_"):
        return {"apikey": key}
    return {"apikey": key, "Authorization": f"Bearer {key}"}
