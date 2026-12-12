# Plan: Supabase Backend Switch

**Phase:** Local single-user app (post-Docker), cross-cutting
**Branch:** feature/supabase-backend-switch
**Status:** done (not yet checked against a real Supabase project)

## Goal
By default everything stays local (Docker Postgres + transcripts volume). On the
Settings page the user can switch the app to Supabase (Postgres + public Storage
bucket) so transcripts can be read from other computers, and switch back.

## Task Groups

### Group 1: Backend config
- New settings keys in the local `settings` table: `storage_backend`
  (`local` | `supabase`), `supabase_url`, `supabase_service_key`, `supabase_db_url`.
- The local Postgres always holds the settings (it is the "config DB"); only the
  data tables (`transcripts`, `channels`, `tags`, `channel_tags`) move.

### Group 2: Web data + storage layer
- `libs/db`: `localQuery()` (always local) and `query()` (active backend).
  Pools per connection string; Supabase pools use TLS without CA verification
  and strip `sslmode` from the URL.
- `libs/storage`: read Markdown from a local `/files/...` path or an `https://`
  Supabase public URL.
- `libs/supabase`: pure helpers (public URL, pg config) + Storage REST calls
  (ensure public bucket).

### Group 3: Settings UI ("dashboard switch")
- Supabase form: Project URL, secret (service_role) key, Session pooler
  connection string. Saving verifies the DB, applies `db/schema.sql`, ensures
  the public `transcripts` bucket and switches the app to Supabase.
- Buttons: switch back to local / switch to Supabase again / forget credentials.
- Dashboard shows where data is stored now, with a link to Settings.

### Group 4: Worker
- Config connection (local) for settings; data connection follows the backend,
  re-read between jobs (never mid-job). On a change it reconnects and applies
  the schema.
- `upload_to_storage` writes locally or uploads to Supabase Storage (REST, upsert)
  and returns the public URL; `download_markdown_from_storage` reads both.

### Group 5: Docs & tests
- Web vitest for helpers and the settings action; worker pytest for storage.
- INSTALL.md / CLAUDE.md: how to switch to Supabase.

## Key Decisions
- Where the switch lives — local `settings` table — the local DB always runs, so
  there is no chicken-and-egg problem; the OpenAI key stays local.
- No Supabase SDK — plain `pg`/`psycopg` + Storage REST via `fetch`/`urllib` —
  no new dependencies, same code path for both backends.
- Session pooler, not direct connection — direct host is IPv6-only and Docker
  usually has no IPv6; psycopg prepared statements disabled for pooler safety.
- Public bucket — files are readable by URL from any computer; DB tables get
  RLS enabled with no policies so the anon API key cannot read or write them.
- No data migration — switching does not copy existing transcripts; switching
  back shows the local ones again.
