-- YouTube to Text — local single-user schema.
--
-- Idempotent: safe to run on every start. Postgres runs it once when the
-- data volume is first created (docker-entrypoint-initdb.d), and the worker
-- re-applies it on every startup so new tables/functions reach old installs.

create extension if not exists pgcrypto;

------------------------------------------------------------
-- helper: auto-update updated_at
------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger as $$
begin
  new.updated_at = now();
  return new;
end;
$$ language plpgsql;

------------------------------------------------------------
-- settings: key/value store edited from the /settings page
-- (openai_api_key lives here)
------------------------------------------------------------
create table if not exists public.settings (
  key         text primary key,
  value       text not null,
  updated_at  timestamptz not null default now()
);

------------------------------------------------------------
-- channels
------------------------------------------------------------
create table if not exists public.channels (
  id              uuid primary key default gen_random_uuid(),
  youtube_id      text unique not null,
  title           text not null,
  description     text,
  thumbnail_url   text,
  slug            text unique not null,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

drop trigger if exists channels_updated_at on public.channels;
create trigger channels_updated_at
  before update on public.channels
  for each row execute function public.set_updated_at();

------------------------------------------------------------
-- transcripts: one row per (video, language)
------------------------------------------------------------
create table if not exists public.transcripts (
  id                uuid primary key default gen_random_uuid(),
  channel_id        uuid references public.channels (id) on delete cascade,
  youtube_video_id  text not null,
  title             text not null,
  description       text,
  thumbnail_url     text,
  slug              text not null,
  language          text not null default 'en',
  duration_seconds  integer,
  markdown_url      text,
  status            text not null default 'pending'
                    check (status in ('pending', 'queued', 'processing', 'done', 'failed', 'waiting_dependency')),
  retry_count       integer not null default 0,
  error_message     text,
  started_at        timestamptz,
  published_at      timestamptz,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  constraint transcripts_video_lang_unique unique (youtube_video_id, language),
  constraint transcripts_slug_unique unique (slug)
);

create index if not exists transcripts_channel_id_idx on public.transcripts (channel_id);
create index if not exists transcripts_status_idx     on public.transcripts (status);

drop trigger if exists transcripts_updated_at on public.transcripts;
create trigger transcripts_updated_at
  before update on public.transcripts
  for each row execute function public.set_updated_at();

------------------------------------------------------------
-- tags / channel_tags
------------------------------------------------------------
create table if not exists public.tags (
  id          uuid primary key default gen_random_uuid(),
  name        text unique not null,
  slug        text unique not null,
  created_at  timestamptz not null default now()
);

create table if not exists public.channel_tags (
  channel_id  uuid not null references public.channels (id) on delete cascade,
  tag_id      uuid not null references public.tags (id) on delete cascade,
  primary key (channel_id, tag_id)
);

------------------------------------------------------------
-- queue: grab next pending job (EN first so translations can depend on it)
------------------------------------------------------------
create or replace function public.grab_pending_transcript()
returns setof public.transcripts
language sql
volatile
as $$
  update public.transcripts
  set status     = 'processing',
      started_at = now()
  where id = (
    select id
    from public.transcripts
    where status = 'pending'
    order by (case when language = 'en' then 0 else 1 end), created_at
    for update skip locked
    limit 1
  )
  returning *;
$$;

create or replace function public.increment_retry_and_fail(
  job_id uuid,
  err_message text
)
returns void
language sql
volatile
as $$
  update public.transcripts
  set status        = 'failed',
      error_message = err_message,
      retry_count   = retry_count + 1
  where id = job_id;
$$;

create or replace function public.wake_dependent_jobs(p_video_id text)
returns integer
language plpgsql
volatile
as $$
declare
  woken integer;
begin
  update public.transcripts
  set status     = 'pending',
      started_at = null
  where youtube_video_id = p_video_id
    and status = 'waiting_dependency';

  get diagnostics woken = row_count;
  return woken;
end;
$$;

create or replace function public.recover_stale_jobs(
  stale_minutes integer default 15,
  max_retries   integer default 3
)
returns integer
language plpgsql
volatile
as $$
declare
  recovered integer;
  woken     integer;
begin
  update public.transcripts
  set status      = 'pending',
      started_at  = null,
      retry_count = retry_count + 1
  where status = 'processing'
    and started_at < now() - (stale_minutes || ' minutes')::interval
    and retry_count < max_retries;

  get diagnostics recovered = row_count;

  update public.transcripts
  set status        = 'failed',
      error_message = 'max retries exceeded (stale job recovery)'
  where status = 'processing'
    and started_at < now() - (stale_minutes || ' minutes')::interval
    and retry_count >= max_retries;

  update public.transcripts t
  set status     = 'pending',
      started_at = null
  where t.status = 'waiting_dependency'
    and exists (
      select 1 from public.transcripts en
      where en.youtube_video_id = t.youtube_video_id
        and en.language = 'en'
        and en.status = 'done'
    );

  get diagnostics woken = row_count;
  recovered := recovered + woken;

  update public.transcripts t
  set status        = 'failed',
      error_message = 'EN dependency failed'
  where t.status = 'waiting_dependency'
    and exists (
      select 1 from public.transcripts en
      where en.youtube_video_id = t.youtube_video_id
        and en.language = 'en'
        and en.status = 'failed'
    );

  return recovered;
end;
$$;

------------------------------------------------------------
-- Supabase hardening (also harmless on plain Postgres).
-- The app connects as the table owner, which bypasses RLS. Enabling RLS with
-- no policies means Supabase's public REST API (anon / authenticated keys)
-- can neither read nor change these tables.
------------------------------------------------------------
alter table public.settings     enable row level security;
alter table public.channels     enable row level security;
alter table public.transcripts  enable row level security;
alter table public.tags         enable row level security;
alter table public.channel_tags enable row level security;

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke execute on function public.grab_pending_transcript() from public, anon, authenticated;
    revoke execute on function public.increment_retry_and_fail(uuid, text) from public, anon, authenticated;
    revoke execute on function public.wake_dependent_jobs(text) from public, anon, authenticated;
    revoke execute on function public.recover_stale_jobs(integer, integer) from public, anon, authenticated;
  end if;
end
$$;
