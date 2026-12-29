-- An event is described once, and its letter, attendance list, budget and report are all written from it.
create table public.events (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  name text not null check (length(trim(name)) between 1 and 160),
  starts_on date, ends_on date, start_time text not null default '' check (start_time ~ '^(([01][0-9]|2[0-3]):[0-5][0-9])?$'), end_time text not null default '' check (end_time ~ '^(([01][0-9]|2[0-3]):[0-5][0-9])?$'),
  venue text not null default '' check (length(venue) <= 200),
  people int check (people between 1 and 100000),
  participants text not null default '' check (length(participants) <= 300),
  speaker text not null default '' check (length(speaker) <= 200), speaker_post text not null default '' check (length(speaker_post) <= 300),
  purpose text not null default '' check (length(purpose) <= 400), about text not null default '' check (length(about) <= 6000), needs text not null default '' check (length(needs) <= 4000),
  budget jsonb not null default '[]' check (jsonb_typeof(budget) = 'array' and jsonb_array_length(budget) <= 60 and pg_column_size(budget) < 20000),
  students jsonb not null default '[]' check (jsonb_typeof(students) = 'array' and jsonb_array_length(students) <= 300 and pg_column_size(students) < 60000),
  club_id uuid references public.clubs(id) on delete set null,
  no_report boolean not null default false, -- The writer said this one needs no report.
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  check (ends_on is null or (starts_on is not null and ends_on >= starts_on))
);
create index on public.events (owner_id, starts_on desc);
create index on public.events (club_id);
create trigger event_touch before update on public.events for each row execute function private.touch();
create function private.event_room() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.events where owner_id = new.owner_id) >= 300 then raise exception 'You have 300 events, which is the most one person can keep. Delete some you no longer need.'; end if;
  return new;
end $$;
create trigger event_room before insert on public.events for each row execute function private.event_room();
revoke execute on function private.event_room() from public, anon, authenticated;

alter table public.events enable row level security;
revoke all on public.events from anon, authenticated;
grant select, delete on public.events to authenticated;
grant insert (name, starts_on, ends_on, start_time, end_time, venue, people, participants, speaker, speaker_post, purpose, about, needs, budget, students, club_id) on public.events to authenticated;
grant update (name, starts_on, ends_on, start_time, end_time, venue, people, participants, speaker, speaker_post, purpose, about, needs, budget, students, club_id, no_report) on public.events to authenticated;
grant all on public.events to service_role;
create policy "own" on public.events for all to authenticated
  using (owner_id = (select auth.uid()) and (select private.my_role()) is not null)
  with check (owner_id = (select auth.uid()) and (select private.my_role()) is not null);

-- Which of an event's papers a template or a document is.
alter table public.templates add column paper text unique check (paper in ('letter', 'duty', 'budget', 'report'));
alter table public.documents add column event_id uuid references public.events(id) on delete set null, add column paper text check (paper in ('letter', 'duty', 'budget', 'report'));
create unique index documents_one_of_each on public.documents (event_id, paper) where event_id is not null;
grant insert (event_id, paper) on public.documents to authenticated;
create function private.on_event_paper() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.event_id is not null and not exists (select 1 from public.events where id = new.event_id and owner_id = new.owner_id) then raise exception 'That event can''t be found.'; end if;
  return new;
end $$;
revoke execute on function private.on_event_paper() from public, anon, authenticated;
-- Runs after document_write, which settles who the owner is. Triggers fire in the order of their names.
create trigger zz_event_paper before insert or update of event_id on public.documents for each row when (new.event_id is not null) execute function private.on_event_paper();

-- Emails about approvals. Each person can turn theirs off.
alter table public.profiles add column mail_alerts boolean not null default true;
create function public.set_mail_alerts(p_on boolean) returns void language sql security definer set search_path = '' as $$
  update public.profiles set mail_alerts = p_on where id = auth.uid() and active $$;
revoke execute on function public.set_mail_alerts(boolean) from public, anon;
grant execute on function public.set_mail_alerts(boolean) to authenticated;
-- Who a letter is waiting for just now. Only the server may ask, because it answers with addresses.
create function public.waiting_on(p_document uuid) returns table (email text, full_name text)
language sql stable security definer set search_path = '' as $$
  select p.email, p.full_name from public.documents d cross join lateral private.current_step(d) a
  join public.profiles p on p.id <> d.owner_id and p.mail_alerts and p.email <> '' and private.holds_step(p, a.role, a.scope, a.profile_id, d.department_id, d.club_id)
  where d.id = p_document and d.status in ('submitted', 'under_review') limit 20 $$;
revoke execute on function public.waiting_on(uuid) from public, anon, authenticated;
grant execute on function public.waiting_on(uuid) to service_role;
