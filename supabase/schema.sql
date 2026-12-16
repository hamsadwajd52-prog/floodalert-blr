-- FloodAlert BLR: crowdsourced waterlogging reports.
--
-- Run this whole file in the Supabase SQL editor (Dashboard → SQL Editor →
-- New query → Run). It is idempotent: safe to run again after an upgrade.

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- Reports
-- ---------------------------------------------------------------------------
create table if not exists public.reports (
  id          uuid primary key default gen_random_uuid(),
  latitude    double precision not null check (latitude between -90 and 90),
  longitude   double precision not null check (longitude between -180 and 180),
  depth       text not null check (depth in ('ankle', 'knee', 'impassable')),
  note        text check (note is null or char_length(note) <= 140),
  photo_url   text check (photo_url is null or photo_url like 'https://%'),
  created_at  timestamptz not null default now()
);

-- Added in v2: anonymous device id (rate limiting, distinct confirmations),
-- one-tap questionnaire answers, and a confirmation counter.
alter table public.reports add column if not exists device_id text not null default 'legacy-unknown';
alter table public.reports add column if not exists answers jsonb not null default '{}'::jsonb;
alter table public.reports add column if not exists confirmations integer not null default 0;

-- Rows created before device ids existed get a placeholder that satisfies
-- the length rule below. New rows always carry a real id from the app.
update public.reports set device_id = 'legacy-unknown' where char_length(device_id) < 8;

alter table public.reports drop constraint if exists reports_device_id_check;
alter table public.reports add constraint reports_device_id_check
  check (char_length(device_id) between 8 and 64);
alter table public.reports drop constraint if exists reports_answers_check;
alter table public.reports add constraint reports_answers_check
  check (jsonb_typeof(answers) = 'object' and pg_column_size(answers) <= 1024);

create index if not exists reports_created_at_idx on public.reports (created_at desc);
create index if not exists reports_device_created_idx on public.reports (device_id, created_at desc);

-- ---------------------------------------------------------------------------
-- Confirmations: "I see this too", one per device per report
-- ---------------------------------------------------------------------------
create table if not exists public.report_confirmations (
  report_id   uuid not null references public.reports (id) on delete cascade,
  device_id   text not null check (char_length(device_id) between 8 and 64),
  created_at  timestamptz not null default now(),
  primary key (report_id, device_id)
);

create index if not exists report_confirmations_device_idx on public.report_confirmations (device_id, created_at desc);

-- ---------------------------------------------------------------------------
-- Abuse limits, enforced in the database so no client can skip them
-- ---------------------------------------------------------------------------
create or replace function public.enforce_report_limits()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  recent integer;
  daily integer;
begin
  select count(*) into recent from public.reports
    where device_id = new.device_id and created_at > now() - interval '10 minutes';
  if recent >= 1 then
    raise exception 'You reported a few minutes ago. Please wait 10 minutes before reporting again.'
      using errcode = 'P0001';
  end if;

  select count(*) into daily from public.reports
    where device_id = new.device_id and created_at > now() - interval '24 hours';
  if daily >= 10 then
    raise exception 'Daily limit reached (10 reports). Thank you for helping; please try again tomorrow.'
      using errcode = 'P0001';
  end if;

  -- Clients never choose these.
  new.id := gen_random_uuid();
  new.created_at := now();
  new.confirmations := 0;
  return new;
end;
$$;

drop trigger if exists reports_limits on public.reports;
create trigger reports_limits
  before insert on public.reports
  for each row execute function public.enforce_report_limits();

create or replace function public.enforce_confirmation_limits()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  owner text;
  daily integer;
begin
  select device_id into owner from public.reports where id = new.report_id;
  if owner is null then
    raise exception 'That report no longer exists.' using errcode = 'P0001';
  end if;
  if owner = new.device_id then
    raise exception 'You cannot confirm your own report.' using errcode = 'P0001';
  end if;

  select count(*) into daily from public.report_confirmations
    where device_id = new.device_id and created_at > now() - interval '24 hours';
  if daily >= 30 then
    raise exception 'Daily confirmation limit reached.' using errcode = 'P0001';
  end if;

  new.created_at := now();
  return new;
end;
$$;

drop trigger if exists confirmations_limits on public.report_confirmations;
create trigger confirmations_limits
  before insert on public.report_confirmations
  for each row execute function public.enforce_confirmation_limits();

-- Keep the counter on the report in step with the confirmations table.
create or replace function public.bump_confirmations()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.reports set confirmations = confirmations + 1 where id = new.report_id;
  return new;
end;
$$;

drop trigger if exists confirmations_bump on public.report_confirmations;
create trigger confirmations_bump
  after insert on public.report_confirmations
  for each row execute function public.bump_confirmations();

-- ---------------------------------------------------------------------------
-- Access rules
-- ---------------------------------------------------------------------------
alter table public.reports enable row level security;
alter table public.report_confirmations enable row level security;

grant usage on schema public to anon, authenticated;

-- Reports: anyone may read recent rows, but never the device id.
revoke all on public.reports from anon, authenticated;
grant select (id, latitude, longitude, depth, note, photo_url, created_at, answers, confirmations)
  on public.reports to anon, authenticated;
grant insert (latitude, longitude, depth, note, photo_url, device_id, answers)
  on public.reports to anon, authenticated;

drop policy if exists "read recent reports" on public.reports;
create policy "read recent reports"
  on public.reports for select
  to anon, authenticated
  using (created_at > now() - interval '24 hours');

drop policy if exists "add report" on public.reports;
create policy "add report"
  on public.reports for insert
  to anon, authenticated
  with check (true);

-- Confirmations: insert only. Counts are read from reports.confirmations.
revoke all on public.report_confirmations from anon, authenticated;
grant insert (report_id, device_id) on public.report_confirmations to anon, authenticated;

drop policy if exists "add confirmation" on public.report_confirmations;
create policy "add confirmation"
  on public.report_confirmations for insert
  to anon, authenticated
  with check (true);

-- No update or delete policies: reports are immutable from the app.

-- ---------------------------------------------------------------------------
-- Photos: public bucket, images only, 5 MB max. Files are named by content
-- hash, so the same photo uploaded by many people is stored once.
-- ---------------------------------------------------------------------------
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
