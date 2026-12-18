-- ParkSetu Nagpur — Supabase PostgreSQL Schema
-- Run this in Supabase SQL Editor if you haven't created the tables yet.

create extension if not exists pgcrypto;

create table if not exists places (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  area text not null,            -- Sitabuldi / Dharampeth / Sadar
  main_road text,                -- nearby main road
  lat double precision not null,
  lng double precision not null,
  lane_type text not null default 'side_lane',  -- side_lane | main_street
  parking_allowed boolean not null default true,
  legal_status text not null default 'no_sign_seen'
    check (legal_status in ('notified', 'no_sign_seen', 'unverified')),
  source text,
  note text,
  created_at timestamptz default now()
);

create table if not exists reports (
  id uuid primary key default gen_random_uuid(),
  place_id uuid not null references places(id) on delete cascade,
  status text not null check (status in ('both', 'two_wheeler', 'full')),
  device_id text not null,
  created_at timestamptz default now()
);

create index if not exists reports_place_created_idx
  on reports (place_id, created_at desc);

-- One report per device per place every 10 minutes
create or replace function limit_reports() returns trigger as $$
begin
  if exists (
    select 1 from reports
    where place_id = new.place_id
      and device_id = new.device_id
      and created_at > now() - interval '10 minutes'
  ) then
    raise exception 'Please wait before reporting this place again';
  end if;
  return new;
end;
$$ language plpgsql;

drop trigger if exists reports_limit on reports;
create trigger reports_limit
  before insert on reports
  for each row execute function limit_reports();

-- Live colour per place, using the last 45 minutes of reports
create or replace view place_status as
select
  p.*,
  count(r.id) as report_count,
  max(r.created_at) as last_report_at,
  case
    when count(r.id) = 0 then 'grey'
    when count(*) filter (where r.status = 'full') * 2 > count(r.id) then 'red'
    when count(*) filter (where r.status = 'both') * 2 > count(r.id) then 'green'
    else 'yellow'
  end as color
from places p
left join reports r
  on r.place_id = p.id
  and r.created_at > now() - interval '45 minutes'
group by p.id;

alter table places enable row level security;
alter table reports enable row level security;

drop policy if exists "read places" on places;
create policy "read places" on places for select to anon using (true);

drop policy if exists "read reports" on reports;
create policy "read reports" on reports for select to anon using (true);

drop policy if exists "add reports" on reports;
create policy "add reports" on reports for insert to anon
  with check (status in ('both', 'two_wheeler', 'full'));

grant usage on schema public to anon;
grant select on places to anon;
grant select, insert on reports to anon;
grant select on place_status to anon;

-- Enable Realtime on reports so clients update live without reload:
alter publication supabase_realtime add table reports;

-- Crowd suggestions for missing lanes (INSERT only by anon; never shown on public map)
create table if not exists place_suggestions (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  lat double precision not null,
  lng double precision not null,
  area text,
  device_id text,
  created_at timestamptz default now()
);

alter table place_suggestions enable row level security;

drop policy if exists "insert place suggestions" on place_suggestions;
create policy "insert place suggestions" on place_suggestions
  for insert to anon
  with check (char_length(trim(name)) between 1 and 60);
grant insert on place_suggestions to anon;
