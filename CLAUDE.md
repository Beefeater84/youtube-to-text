# YouTube to Text

## If the user wants to install or run this app

Follow **[INSTALL.md](INSTALL.md)** step by step. Assume the user does not write
code and that Docker may not be installed. Never ask them to paste their OpenAI
key into the chat; they paste it on the app's Settings page
(http://localhost:3000/settings).

## Architecture (local, single user)

Everything runs with `docker compose up -d --build` (see `docker-compose.yml`):

- `db`: Postgres 17. Schema in `db/schema.sql`. It is idempotent: the worker
  re-applies it on every start, so add changes there with `if not exists` /
  `create or replace`.
- `web`: Next.js app (`web/`). Reads Postgres directly through `pg`
  (`web/libs/db`). No authentication: the port is bound to 127.0.0.1 only.
  `/settings` stores the OpenAI key in the `settings` table.
- `worker`: Python (`worker/`). Polls the `transcripts` table, fetches captions
  with yt-dlp, cleans up and translates them with OpenAI (key read from
  `settings` on every job), and writes Markdown to the `transcripts` volume.
  The web app serves those files at `/files/{shard}/{videoId}/{lang}.md`.

Transcript text is stored only as files, never in Postgres.

## Development

- Web tests: `cd web && npx vitest run`; typecheck: `npx tsc --noEmit`.
- Worker tests run inside the container:
  `docker compose run --rm -v ./worker/tests:/app/tests --entrypoint sh worker -c "pip install -q pytest pytest-mock && python -m pytest -q"`.
