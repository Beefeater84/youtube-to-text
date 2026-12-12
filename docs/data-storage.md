> **Outdated (Dec 2026):** the app now runs locally for one user with Docker Compose. Supabase, Google auth and the VPS deploy were removed. See `CLAUDE.md` and `INSTALL.md` for the current architecture.

# Data Storage

How transcript data is stored across the system.

## Database (Supabase Postgres)

The database holds **metadata only**, never the full transcript text.

### `channels` table

One row per YouTube channel. Key fields: `youtube_id`, `title`, `slug`.

### `transcripts` table

One row per video transcript. Key fields:

| Field | Purpose |
|-------|---------|
| `youtube_video_id` | Unique YouTube video ID (e.g. `dQw4w9WgXcQ`) |
| `channel_id` | FK to `channels` |
| `user_id` | FK to `auth.users`, nullable (who created this job) |
| `slug` | URL-safe identifier for the transcript page |
| `language` | Language code of this transcript version |
| `duration_seconds` | Video length in seconds |
| `markdown_url` | URL to the `.md` file in storage |
| `status` | Pipeline state: `pending → queued → processing → done / failed` |
| `published_at` | When the transcript was made publicly available |

RLS policies: public read access; insert/update restricted to the owning authenticated user.

### `profiles` table

One row per registered user (auto-created on signup via database trigger). Key fields:

| Field | Purpose |
|-------|---------|
| `id` | PK, FK to `auth.users` |
| `display_name` | Name from Google account |
| `avatar_url` | Avatar from Google account |
| `preferred_languages` | Default languages for new transcript jobs (always includes `en`) |

RLS policies: users can read and update only their own profile.

### `tags` table

One row per tag. Key fields: `name`, `slug`. Public read access via RLS.

### `channel_tags` table

Junction table for many-to-many relationship between channels and tags. Composite PK: (`channel_id`, `tag_id`). Public read access via RLS.

## File Storage (Supabase Storage)

Transcript content is stored as Markdown files in a **public** Supabase Storage bucket named `transcripts`.

### Path Convention

```
{shard}/{videoId}/{lang}.md
```

- `shard` = first 2 characters of `videoId` (~4000 possible shards).
- All translations for one video live in the same directory.
- Example: `Id/IdoVd4XHbDE/en.md`

### Bucket Setup

The worker creates the bucket automatically on first startup via the Supabase admin client:

```typescript
await supabase.storage.createBucket('transcripts', { public: true });
```

### URL Resolution

The `markdown_url` field in the database contains the **full public URL** to the file. During v0.1 development, files were served from `web/public/sample-transcripts/` as static assets. From v0.3+, files are served from Supabase Storage public URLs.

### Why Not Store Text in the Database

- Storage cost: Postgres storage is more expensive than object storage.
- CDN: Supabase Storage has built-in CDN for global delivery.
- Decoupling: the rendering pipeline only needs a URL, not a DB query for content.
- Backup: files are independently versioned and backed up in object storage.

## Authentication

Authentication is handled by Supabase Auth with Google OAuth as the sole provider. Google credentials (`GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`) are stored in the root `.env` file (not in git) and referenced from `supabase/config.toml`.

On first login, a database trigger automatically creates a `profiles` row from the Google account metadata.

## Worker Environment Variables

The worker process requires the following environment variables (stored in `.env`, not in git):

- `SUPABASE_URL` — Supabase project URL (same as `NEXT_PUBLIC_SUPABASE_URL`)
- `SUPABASE_SERVICE_ROLE_KEY` — Service role key for bypassing RLS
- `OPENAI_API_KEY` — OpenAI API key for transcript cleanup and structuring
- `POLL_INTERVAL_MS` — (optional, default 5000) How often to poll for new jobs
- `STALE_MINUTES` — (optional, default 15) Threshold for stale job recovery
- `MAX_RETRIES` — (optional, default 3) Max retry attempts before marking job as failed

## Relationship Between Video ID and Data

A single YouTube video can have multiple transcript files (one per language). The `youtube_video_id` is the primary link between:

1. The `transcripts` row in the database (metadata).
2. The `.md` file in storage (content).
3. The YouTube embed on the page (video playback).
