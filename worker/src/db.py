"""Postgres access for the worker (plain psycopg, no Supabase)."""

from __future__ import annotations

import logging
import os
import time
from datetime import datetime, timezone
from typing import Any

import psycopg
from psycopg.rows import dict_row

from src import config
from src.models import TranscriptJob
from src.slugify import slugify

logger = logging.getLogger(__name__)

_conn: psycopg.Connection | None = None


class MissingApiKey(RuntimeError):
    """Raised when no OpenAI key is configured in Settings."""


def get_conn() -> psycopg.Connection:
    """Return a shared autocommit connection, reconnecting if it was dropped."""
    global _conn
    if _conn is None or _conn.closed or _conn.broken:
        _conn = psycopg.connect(config.DATABASE_URL, autocommit=True, row_factory=dict_row)
    return _conn


def _execute(sql: str, params: tuple | dict | None = None) -> list[dict[str, Any]]:
    """Run one statement and return its rows (empty list if it returns none)."""
    with get_conn().cursor() as cur:
        cur.execute(sql, params)
        if cur.description is None:
            return []
        return list(cur.fetchall())


def wait_for_db(timeout_s: float = 120) -> None:
    """Block until Postgres accepts connections (it may still be starting)."""
    deadline = time.monotonic() + timeout_s
    while True:
        try:
            _execute("select 1")
            return
        except psycopg.OperationalError as e:
            if time.monotonic() > deadline:
                raise
            logger.info("waiting for database... (%s)", str(e).strip().splitlines()[0])
            time.sleep(2)


def apply_schema() -> None:
    """Apply the idempotent schema so upgrades reach existing installs."""
    path = config.SCHEMA_FILE
    if not os.path.exists(path):
        logger.warning("schema file not found at %s, skipping", path)
        return
    with open(path, encoding="utf-8") as f:
        sql = f.read()
    with get_conn().cursor() as cur:
        cur.execute(sql)
    logger.info("schema applied")


def get_setting(key: str) -> str | None:
    rows = _execute("select value from public.settings where key = %s", (key,))
    return rows[0]["value"] if rows else None


def get_openai_key() -> str:
    """Return the OpenAI key from Settings (or the env fallback)."""
    key = get_setting("openai_api_key") or config.OPENAI_API_KEY_ENV
    if not key:
        raise MissingApiKey(
            "OpenAI API key is not set. Open the Settings page and paste your key."
        )
    return key


def has_openai_key() -> bool:
    try:
        get_openai_key()
        return True
    except MissingApiKey:
        return False


def grab_next_job() -> TranscriptJob | None:
    """Atomically grab the next pending job."""
    rows = _execute("select * from public.grab_pending_transcript()")
    if not rows:
        return None
    row = rows[0]
    data = {k: row.get(k) for k in TranscriptJob.__dataclass_fields__}
    for k, v in data.items():
        if isinstance(v, datetime):
            data[k] = v.isoformat()
        elif k in ("id", "channel_id") and v is not None:
            data[k] = str(v)
    return TranscriptJob(**data)


def recover_stale_jobs() -> None:
    """Reset jobs stuck in 'processing' state from previous crashes."""
    rows = _execute(
        "select public.recover_stale_jobs(%s, %s) as n",
        (config.STALE_MINUTES, config.MAX_RETRIES),
    )
    recovered = rows[0]["n"] if rows else 0
    if recovered:
        logger.info("recovered %d stale job(s)", recovered)


def ensure_storage_dir() -> None:
    os.makedirs(config.TRANSCRIPTS_DIR, exist_ok=True)


def mark_job_done(
    job_id: str,
    markdown_url: str,
    duration_seconds: int,
    *,
    video_id: str | None = None,
) -> None:
    """Mark a job done. When video_id is given, wake non-EN jobs waiting on it."""
    _execute(
        """
        update public.transcripts
        set status = 'done', markdown_url = %s, duration_seconds = %s,
            published_at = %s, error_message = null
        where id = %s
        """,
        (markdown_url, duration_seconds, datetime.now(timezone.utc), job_id),
    )
    if video_id:
        wake_dependents(video_id)


def mark_job_failed(job_id: str, error_message: str) -> None:
    _execute("select public.increment_retry_and_fail(%s, %s)", (job_id, error_message))


def requeue_job(job_id: str) -> None:
    """Put a job back to pending (used when the API key is missing)."""
    _execute(
        "update public.transcripts set status = 'pending', started_at = null where id = %s",
        (job_id,),
    )


def enrich_transcript(
    job_id: str,
    *,
    title: str,
    slug: str,
    thumbnail_url: str,
    duration_seconds: int,
    channel_id: str,
) -> None:
    """Update the transcript record with metadata fetched by the worker."""
    slug = _unique_slug(slug, exclude_id=job_id)
    _execute(
        """
        update public.transcripts
        set title = %s, slug = %s, thumbnail_url = %s,
            duration_seconds = %s, channel_id = %s
        where id = %s
        """,
        (title, slug, thumbnail_url, duration_seconds, channel_id or None, job_id),
    )


def _unique_slug(slug: str, *, exclude_id: str | None = None) -> str:
    """Append -2, -3, ... if another transcript already uses this slug."""
    candidate = slug or "transcript"
    n = 2
    while True:
        rows = _execute(
            "select id from public.transcripts where slug = %s and (%s::uuid is null or id <> %s::uuid)",
            (candidate, exclude_id, exclude_id),
        )
        if not rows:
            return candidate
        candidate = f"{slug}-{n}"
        n += 1


def find_or_create_channel(channel_name: str, youtube_channel_id: str) -> str:
    """Find a channel by YouTube ID or create it. Returns the channel UUID."""
    slug = slugify(channel_name) or youtube_channel_id.lower()

    rows = _execute("select id from public.channels where youtube_id = %s", (youtube_channel_id,))
    if rows:
        channel_id = str(rows[0]["id"])
        clash = _execute(
            "select id from public.channels where slug = %s and id <> %s", (slug, channel_id)
        )
        if not clash:
            _execute(
                "update public.channels set title = %s, slug = %s where id = %s",
                (channel_name, slug, channel_id),
            )
        return channel_id

    rows = _execute("select id from public.channels where slug = %s", (slug,))
    if rows:
        return str(rows[0]["id"])

    rows = _execute(
        "insert into public.channels (youtube_id, title, slug) values (%s, %s, %s) returning id",
        (youtube_channel_id, channel_name, slug),
    )
    return str(rows[0]["id"])


def get_channel_title(channel_id: str) -> str | None:
    """Return the channel's (English) title, or None if it doesn't exist."""
    rows = _execute("select title from public.channels where id = %s", (channel_id,))
    return rows[0]["title"] if rows else None


def create_sibling_transcript(
    original_job: TranscriptJob,
    *,
    language: str,
    slug: str,
    markdown_url: str,
    duration_seconds: int,
    title: str,
    thumbnail_url: str | None,
    channel_id: str | None,
) -> None:
    """Create a done transcript row for the same video in another language.
    Skips silently if the (video, language) pair already exists."""
    _execute(
        """
        insert into public.transcripts
          (youtube_video_id, language, title, slug, description, thumbnail_url,
           duration_seconds, channel_id, markdown_url, status, published_at)
        values (%s, %s, %s, %s, %s, %s, %s, %s, %s, 'done', %s)
        on conflict (youtube_video_id, language) do nothing
        """,
        (
            original_job.youtube_video_id,
            language,
            title,
            _unique_slug(slug),
            original_job.description,
            thumbnail_url,
            duration_seconds,
            channel_id,
            markdown_url,
            datetime.now(timezone.utc),
        ),
    )


def find_done_transcript(video_id: str, language: str) -> dict | None:
    """Find a completed transcript for the given video and language."""
    rows = _execute(
        """
        select id, markdown_url, duration_seconds, title, thumbnail_url, channel_id
        from public.transcripts
        where youtube_video_id = %s and language = %s and status = 'done'
        limit 1
        """,
        (video_id, language),
    )
    if not rows:
        return None
    row = rows[0]
    row["id"] = str(row["id"])
    if row.get("channel_id") is not None:
        row["channel_id"] = str(row["channel_id"])
    return row


def create_pending_job(video_id: str, language: str, user_id: str | None = None) -> None:
    """Create a pending job; no-op if the (video, language) pair exists."""
    slug = video_id if language == "en" else f"{video_id}-{language}"
    _execute(
        """
        insert into public.transcripts (youtube_video_id, language, title, slug, status)
        values (%s, %s, %s, %s, 'pending')
        on conflict do nothing
        """,
        (video_id, language, video_id, slug),
    )


def defer_for_dependency(job_id: str) -> None:
    """Park a job until its EN dependency is done."""
    _execute(
        "update public.transcripts set status = 'waiting_dependency', started_at = null where id = %s",
        (job_id,),
    )


def wake_dependents(video_id: str) -> None:
    rows = _execute("select public.wake_dependent_jobs(%s) as n", (video_id,))
    woken = rows[0]["n"] if rows else 0
    if woken:
        logger.info("woke %d dependent job(s) for %s", woken, video_id)


def download_markdown_from_storage(markdown_url: str) -> str:
    """Read a transcript .md file from local storage by its /files/... URL."""
    prefix = config.TRANSCRIPTS_URL_PREFIX.rstrip("/") + "/"
    rel = markdown_url.split(prefix, 1)[-1] if prefix in markdown_url else markdown_url.lstrip("/")
    path = os.path.join(config.TRANSCRIPTS_DIR, *rel.split("/"))
    with open(path, encoding="utf-8") as f:
        return f.read()
