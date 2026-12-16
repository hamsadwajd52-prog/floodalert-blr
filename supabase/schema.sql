-- FloodAlert BLR: crowdsourced waterlogging reports.
-- Run this once in the Supabase SQL editor (Dashboard → SQL Editor → New query).

create extension if not exists pgcrypto;

create table if not exists public.reports (
  id          uuid primary key default gen_random_uuid(),
  latitude    double precision not null check (latitude between -90 and 90),
  longitude   double precision not null check (longitude between -180 and 180),
  depth       text not null check (depth in ('ankle', 'knee', 'impassable')),
  note        text check (note is null or char_length(note) <= 140),
  photo_url   text check (photo_url is null or photo_url like 'https://%'),
  created_at  timestamptz not null default now()
);

-- The app only ever asks for recent reports.
create index if not exists reports_created_at_idx on public.reports (created_at desc);

alter table public.reports enable row level security;

-- Expose the table to the API roles. Row-level security below decides what
-- each request may actually do.
grant usage on schema public to anon, authenticated;
grant select, insert on public.reports to anon, authenticated;

-- Anyone may read reports from the last day. Older rows are kept for analysis
-- but are never served to the app.
drop policy if exists "read recent reports" on public.reports;
create policy "read recent reports"
  on public.reports for select
  to anon, authenticated
  using (created_at > now() - interval '24 hours');

-- Anyone may add a report. Clients cannot choose the id or timestamp.
drop policy if exists "add report" on public.reports;
create policy "add report"
  on public.reports for insert
  to anon, authenticated
  with check (created_at <= now() + interval '1 minute');

-- No update or delete policies: reports are immutable from the app.

-- Public bucket for report photos. Images only, 5 MB max.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('report-photos', 'report-photos', true, 5242880, array['image/jpeg', 'image/png', 'image/webp', 'image/heic'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "read report photos" on storage.objects;
create policy "read report photos"
  on storage.objects for select
  to anon, authenticated
  using (bucket_id = 'report-photos');

drop policy if exists "upload report photos" on storage.objects;
create policy "upload report photos"
  on storage.objects for insert
  to anon, authenticated
  with check (bucket_id = 'report-photos');

-- Optional housekeeping: remove reports older than 30 days.
-- Schedule with pg_cron if the extension is enabled on your project:
--   select cron.schedule('purge-old-reports', '0 3 * * *',
--     $$delete from public.reports where created_at < now() - interval '30 days'$$);
