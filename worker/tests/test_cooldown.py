"""Failed Supabase connections are not retried on every poll."""

from __future__ import annotations

from unittest.mock import MagicMock, patch

import psycopg
import pytest

from src import db
from src.backend import Backend


def _supabase(password: str) -> Backend:
    return Backend("supabase", f"postgresql://u:{password}@host/db", "https://x.supabase.co", "k")


@pytest.fixture(autouse=True)
def fresh_cooldown(monkeypatch):
    monkeypatch.setattr(db, "_cooldown", db._Cooldown())


def test_same_details_wait_and_new_details_connect_at_once():
    with patch("src.db.psycopg.connect", side_effect=psycopg.OperationalError("bad password")) as connect:
        for _ in range(3):
            with pytest.raises(psycopg.OperationalError, match="bad password"):
                db._connect(_supabase("old"))
        assert connect.call_count == 1

    with patch("src.db.psycopg.connect", return_value=MagicMock()) as connect:
        db._connect(_supabase("new"))
        assert connect.call_count == 1


def test_pause_grows_up_to_five_minutes():
    now = [1000.0]
    with (
        patch("src.db.time.monotonic", side_effect=lambda: now[0]),
        patch("src.db.psycopg.connect", side_effect=psycopg.OperationalError("down")),
    ):
        pauses = []
        for _ in range(8):
            with pytest.raises(psycopg.OperationalError):
                db._connect(_supabase("old"))
            pauses.append(db._cooldown.until - now[0])
            now[0] = db._cooldown.until + 1
    assert pauses == [10, 20, 40, 80, 160, 300, 300, 300]


@pytest.mark.parametrize(
    "message",
    [
        'FATAL:  password authentication failed for user "postgres"',
        "FATAL:  (ECIRCUITBREAKER) too many authentication failures",
    ],
)
def test_rejected_password_waits_longest_at_once(message):
    with (
        patch("src.db.time.monotonic", return_value=1000.0),
        patch("src.db.psycopg.connect", side_effect=psycopg.OperationalError(message)),
        pytest.raises(psycopg.OperationalError),
    ):
        db._connect(_supabase("old"))
    assert db._cooldown.until == 1300
