-- What letterly has learned about each writer. Theirs alone: nobody else can read it, whatever their role.
create table public.memories (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  fact text not null check (length(trim(fact)) between 3 and 300),
  names text[] not null default '{}' check (cardinality(names) <= 12), -- People named in it, so their names can be kept from the AI.
  created_at timestamptz not null default now()
);
create unique index on public.memories (profile_id, lower(fact));
create function private.memory_room() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.memories where profile_id = new.profile_id) >= 500 then raise exception 'Your memory holds 500 things, which is the most it can keep. Delete some you no longer need.'; end if;
  return new;
end $$;
create trigger memory_room before insert on public.memories for each row execute function private.memory_room();
revoke execute on function private.memory_room() from public, anon, authenticated;
alter table public.memories enable row level security;
revoke all on public.memories from anon, authenticated;
grant select, delete on public.memories to authenticated;
grant insert (fact, names) on public.memories to authenticated;
grant all on public.memories to service_role;
create policy "own" on public.memories for all to authenticated
  using (profile_id = (select auth.uid()) and (select private.my_role()) is not null)
  with check (profile_id = (select auth.uid()) and (select private.my_role()) is not null);
