# Validation: Supabase Backend Switch

## Libraries & Tools
- vitest (web), pytest + pytest-mock (worker), `tsc --noEmit`.

## Scorecard
- [ ] Fresh install: Settings says "Local", dashboard works as before.
- [ ] Wrong Supabase password → clear error, backend stays local.
- [ ] Valid credentials → bucket `transcripts` exists and is public, tables exist, backend = Supabase.
- [ ] New transcript in Supabase mode: row in Supabase `transcripts`, file at
      `https://<ref>.supabase.co/storage/v1/object/public/transcripts/<shard>/<id>/en.md`.
- [ ] A second computer with the same Supabase settings sees the same transcripts.
- [ ] Switch back to local → local transcripts visible again.

## Smoke Tests
- `cd web && npx vitest run && npx tsc --noEmit`
- Worker pytest command from CLAUDE.md.
- `docker compose up -d --build`, open http://localhost:3000/settings.
