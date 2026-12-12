"""Which backend (local or Supabase) holds the transcripts."""

from __future__ import annotations

from dataclasses import dataclass, field
from urllib.parse import urlparse

SUPABASE_BUCKET = "transcripts"


@dataclass(frozen=True)
class Backend:
    kind: str  # "local" | "supabase"
    db_url: str = field(repr=False)
    supabase_url: str | None = None
    service_key: str | None = field(default=None, repr=False)

    @staticmethod
    def local(db_url: str) -> "Backend":
        return Backend(kind="local", db_url=db_url)

    def describe(self) -> str:
        if self.kind == "supabase":
            return f"Supabase ({urlparse(self.supabase_url or '').hostname})"
        return "local"


def backend_from_settings(settings: dict[str, str], *, local_db_url: str) -> Backend:
    """Build the backend from the settings table. Anything incomplete means local."""
    if settings.get("storage_backend") == "supabase":
        url = (settings.get("supabase_url") or "").rstrip("/")
        key = settings.get("supabase_service_key") or ""
        db_url = settings.get("supabase_db_url") or ""
        if url and key and db_url:
            return Backend(kind="supabase", db_url=db_url, supabase_url=url, service_key=key)
    return Backend.local(local_db_url)
