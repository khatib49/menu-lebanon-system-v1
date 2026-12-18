-- Step 1 of the database move: each business's data is saved as one JSON document.
-- The app's logic still works on these documents in memory; lib/persistence.ts loads them on start
-- and saves a business after every change. `version` stops an older server from writing over newer data.

create table if not exists tawla_venues (
  slug text primary key,
  data jsonb not null,
  version integer not null default 1,
  updated_at timestamptz not null default now()
);

-- Platform-wide data, such as the subscription plans. One row per key.
create table if not exists tawla_platform (
  key text primary key,
  data jsonb not null,
  version integer not null default 1,
  updated_at timestamptz not null default now()
);

-- Only the server reads and writes these tables, with the database password.
-- Row Level Security with no policies keeps Supabase's public API (anon and signed-in browser keys) out.
alter table tawla_venues enable row level security;
alter table tawla_platform enable row level security;

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke all on table tawla_venues, tawla_platform from anon;
  end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    revoke all on table tawla_venues, tawla_platform from authenticated;
  end if;
end $$;

-- Uploaded photos and 3D files live in a private Supabase Storage bucket, served through /api/media.
-- Only on Supabase: a plain Postgres has no storage schema.
do $$
begin
  if exists (select 1 from information_schema.tables where table_schema = 'storage' and table_name = 'buckets') then
    insert into storage.buckets (id, name, public, file_size_limit)
    values ('tawla-media', 'tawla-media', false, 41943040)
    on conflict (id) do nothing;
  end if;
end $$;
