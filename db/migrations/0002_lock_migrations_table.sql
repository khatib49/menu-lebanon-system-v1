-- The list of applied migrations is internal too: keep Supabase's public API out of it, like the other tables.
alter table tawla_migrations enable row level security;

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke all on table tawla_migrations from anon;
  end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    revoke all on table tawla_migrations from authenticated;
  end if;
end $$;
