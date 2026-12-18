-- ParkSetu Nagpur — Place Suggestions Table & RLS
-- Run in Supabase SQL Editor.
-- Allows anonymous drivers to suggest missing lanes (INSERT only; never shown on public map).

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

grant usage on schema public to anon;
grant insert on place_suggestions to anon;
