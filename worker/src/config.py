from __future__ import annotations

import os


def _require_env(name: str) -> str:
    """Read an environment variable or fail fast with a clear message."""
    value = os.environ.get(name)
    if not value:
        raise RuntimeError(f"Missing required environment variable: {name}")
    return value


# Postgres connection string, e.g. postgresql://app:app@db:5432/app
DATABASE_URL: str = _require_env("DATABASE_URL")

# Directory where transcript .md files are written. Shared with the web
# container through a Docker volume.
TRANSCRIPTS_DIR: str = os.environ.get("TRANSCRIPTS_DIR", "/data/transcripts")

# Public URL prefix the web app serves TRANSCRIPTS_DIR under.
TRANSCRIPTS_URL_PREFIX: str = "/files"

# Optional fallback. The normal place for the key is the /settings page,
# which stores it in the `settings` table.
OPENAI_API_KEY_ENV: str | None = os.environ.get("OPENAI_API_KEY") or None
OPENAI_MODEL: str = os.environ.get("OPENAI_MODEL", "gpt-4o-mini")

POLL_INTERVAL_S: float = float(os.environ.get("POLL_INTERVAL_MS", "5000")) / 1000
STALE_MINUTES: int = int(os.environ.get("STALE_MINUTES", "15"))
MAX_RETRIES: int = int(os.environ.get("MAX_RETRIES", "3"))

SCHEMA_FILE: str = os.environ.get("SCHEMA_FILE", "/app/db/schema.sql")
