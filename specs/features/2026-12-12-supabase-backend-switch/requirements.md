# Requirements: Supabase Backend Switch

## Functional Requirements
- Default backend is `local`; a fresh install behaves exactly as before.
- Settings page shows the current backend and a Supabase form.
- Saving Supabase credentials MUST: check the DB connection, apply the schema,
  create (or make public) the `transcripts` bucket, then set `storage_backend=supabase`.
  Any failure leaves the backend unchanged and shows a plain-language message.
- The user can switch back to local and again to Supabase without re-typing
  credentials, and can delete the stored credentials (only while on local).
- In Supabase mode the web app reads all transcript data from Supabase Postgres
  and Markdown from the public Storage URL; the worker writes there.
- The worker never switches backend in the middle of a job.
- Secrets are never shown in full (masked like the OpenAI key).

## Modules & Packages
- No new packages. Web: `pg` 8.x, built-in `fetch`. Worker: `psycopg` 3, stdlib `urllib`.

## Constraints
- `db/schema.sql` stays idempotent and must run on both plain Postgres and Supabase.
- Transcript text is never stored in Postgres.
- TypeScript strict; tests: `npx vitest run`, `npx tsc --noEmit`, worker pytest.
