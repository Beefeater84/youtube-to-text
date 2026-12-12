"""Storage backend switch: local volume vs Supabase Storage."""

from __future__ import annotations

from unittest.mock import MagicMock, patch

from src import config, storage
from src.backend import Backend, backend_from_settings
from src.pipeline import upload_to_storage as uts

SUPA = Backend(
    kind="supabase",
    db_url="postgresql://postgres.ref:pw@aws-0-eu.pooler.supabase.com:5432/postgres",
    supabase_url="https://ref.supabase.co",
    service_key="sb_secret_abc",
)


def test_backend_defaults_to_local():
    assert backend_from_settings({}, local_db_url="pg://local").kind == "local"


def test_backend_incomplete_supabase_falls_back_to_local():
    b = backend_from_settings(
        {"storage_backend": "supabase", "supabase_url": "https://ref.supabase.co"},
        local_db_url="pg://local",
    )
    assert b == Backend.local("pg://local")


def test_backend_supabase_complete():
    b = backend_from_settings(
        {
            "storage_backend": "supabase",
            "supabase_url": "https://ref.supabase.co/",
            "supabase_service_key": "sb_secret_abc",
            "supabase_db_url": SUPA.db_url,
        },
        local_db_url="pg://local",
    )
    assert b == SUPA
    assert "sb_secret_abc" not in repr(b)


def test_upload_local_writes_file(tmp_path, monkeypatch):
    monkeypatch.setattr(config, "TRANSCRIPTS_DIR", str(tmp_path))
    monkeypatch.setattr(uts, "current_backend", lambda: Backend.local("pg://local"))

    url = uts.upload_to_storage("abc123XYZ", "en", "# hi")

    assert url == "/files/ab/abc123XYZ/en.md"
    assert (tmp_path / "ab" / "abc123XYZ" / "en.md").read_text(encoding="utf-8") == "# hi"
    assert storage.read_markdown(url) == "# hi"


def test_upload_supabase_posts_to_bucket(monkeypatch):
    monkeypatch.setattr(uts, "current_backend", lambda: SUPA)
    response = MagicMock()
    response.__enter__.return_value = response

    with patch("src.storage.urllib.request.urlopen", return_value=response) as urlopen:
        url = uts.upload_to_storage("abc123XYZ", "ru", "# привет")

    assert url == "https://ref.supabase.co/storage/v1/object/public/transcripts/ab/abc123XYZ/ru.md"
    req = urlopen.call_args.args[0]
    assert req.full_url == "https://ref.supabase.co/storage/v1/object/transcripts/ab/abc123XYZ/ru.md"
    assert req.get_method() == "POST"
    assert req.get_header("X-upsert") == "true"
    assert req.get_header("Apikey") == "sb_secret_abc"
    # sb_ keys are not JWTs: Supabase rejects them as a Bearer token.
    assert req.get_header("Authorization") is None
    assert req.data == "# привет".encode("utf-8")


def test_read_markdown_from_public_url():
    response = MagicMock()
    response.__enter__.return_value = response
    response.read.return_value = "# remote".encode("utf-8")
    with patch("src.storage.urllib.request.urlopen", return_value=response) as urlopen:
        text = storage.read_markdown("https://ref.supabase.co/storage/v1/object/public/transcripts/ab/x/en.md")
    assert text == "# remote"
    assert urlopen.call_args.args[0].startswith("https://ref.supabase.co/")


def test_legacy_service_role_key_also_sent_as_bearer():
    assert storage.auth_headers("eyJhbGciOi.x.y") == {
        "apikey": "eyJhbGciOi.x.y",
        "Authorization": "Bearer eyJhbGciOi.x.y",
    }
