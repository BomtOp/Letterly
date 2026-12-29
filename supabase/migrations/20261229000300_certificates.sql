-- What an event came to, once it is over. The year's record adds these up.
alter table public.events
  add column attended int check (attended between 0 and 100000),
  add column spent numeric(12, 2) check (spent >= 0 and spent <= 1000000000),
  -- Who signs its certificates, in ink: [{post, name}], from left to right.
  add column signers jsonb not null default '[{"post":"Faculty Coordinator","name":""},{"post":"Head of the Department","name":""},{"post":"Principal","name":""}]'
    check (jsonb_typeof(signers) = 'array' and jsonb_array_length(signers) <= 3 and pg_column_size(signers) < 2000);
grant insert (attended, spent), update (attended, spent, signers) on public.events to authenticated;

-- A certificate says what was true on the day it was given, so it keeps its own copy of the event. It goes on answering for itself after the event, or the account that gave it, is gone.
create table public.certificates (
  id uuid primary key default gen_random_uuid(),
  event_id uuid references public.events(id) on delete set null,
  owner_id uuid references public.profiles(id) on delete set null,
  code text not null unique default upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 12)) check (code ~ '^[0-9A-F]{12}$'), -- The first 12 digits of a random uuid are all random.
  name text not null check (length(trim(name)) between 1 and 120),
  roll text not null default '' check (length(roll) <= 40),
  kind text not null check (kind in ('participation', 'achievement', 'appreciation')),
  award text not null default '' check (length(award) <= 120),
  event_name text not null, starts_on date not null, ends_on date, venue text not null, club_name text not null,
  given_by text not null, given_post text not null,
  taken_back boolean not null default false,
  created_at timestamptz not null default now()
);
create index on public.certificates (event_id, created_at);
create index on public.certificates (owner_id);
-- Nobody gets the same certificate twice.
create unique index certificates_once on public.certificates (event_id, kind, lower(award), lower(name), lower(roll)) where not taken_back;
alter table public.certificates enable row level security;
revoke all on public.certificates from anon, authenticated;
grant select, update (taken_back) on public.certificates to authenticated;
grant all on public.certificates to service_role;
create policy "own" on public.certificates for select to authenticated using (owner_id = (select auth.uid()) and (select private.my_role()) is not null);
create policy "own take back" on public.certificates for update to authenticated
  using (owner_id = (select auth.uid()) and (select private.my_role()) is not null) with check (owner_id = (select auth.uid()));

-- Only the college's own staff and club heads give certificates: a code that anybody could make would prove nothing.
create function private.may_certify(p_club uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce(private.my_role() in ('super_admin', 'management', 'hod', 'faculty') or (private.my_role() = 'club_head' and p_club = private.my_club()), false) $$;
revoke execute on function private.may_certify(uuid) from public, anon;

-- Gives one certificate to each person who hasn't had the same one, and answers how many that was.
create function public.give_certificates(p_event uuid, p_kind text, p_award text, p_people jsonb) returns int
language plpgsql security definer set search_path = '' as $$
declare e public.events; me public.profiles; n int;
begin
  select * into me from public.profiles where id = auth.uid() and active;
  select * into e from public.events where id = p_event and owner_id = me.id for update;
  if e.id is null then raise exception 'That event can''t be found.'; end if;
  if not private.may_certify(e.club_id) then raise exception 'Certificates come from faculty, or from the head of the club holding the event.'; end if;
  if e.starts_on is null then raise exception 'Give the event its date first. Every certificate carries it.'; end if;
  if jsonb_typeof(p_people) is distinct from 'array' or jsonb_array_length(p_people) not between 1 and 500 then raise exception 'Give certificates to between 1 and 500 people at a time.'; end if;
  insert into public.certificates (event_id, owner_id, name, roll, kind, award, event_name, starts_on, ends_on, venue, club_name, given_by, given_post)
    select e.id, me.id, trim(p ->> 'name'), trim(coalesce(p ->> 'roll', '')), p_kind, case when p_kind = 'participation' then '' else trim(coalesce(p_award, '')) end,
      e.name, e.starts_on, e.ends_on, e.venue, coalesce((select c.name from public.clubs c where c.id = e.club_id), ''), me.full_name, me.designation
    from jsonb_array_elements(p_people) with ordinality as x(p, at) order by at
    on conflict do nothing;
  get diagnostics n = row_count;
  if (select count(*) from public.certificates where event_id = e.id) > 1000 then raise exception 'An event holds 1,000 certificates, and this would be more.'; end if;
  return n;
end $$;
revoke execute on function public.give_certificates(uuid, text, text, jsonb) from public, anon;
grant execute on function public.give_certificates(uuid, text, text, jsonb) to authenticated;

/**
 * The events that began between two days, for a club's yearly record. The college office sees any club's, and a club's head sees their own club's, whoever wrote
 * the event down. Everyone else sees only their own events. Students' names, and the wording of the event, are never part of it.
 */
create function public.events_between(p_club uuid, p_from date, p_to date)
returns table (id uuid, mine boolean, written_by text, name text, starts_on date, ends_on date, venue text, speaker text, people int, attended int, planned numeric, spent numeric, certificates bigint)
language sql stable security definer set search_path = '' as $$
  select e.id, e.owner_id = auth.uid(), p.full_name, e.name, e.starts_on, e.ends_on, e.venue, e.speaker, e.people, e.attended,
    (select sum(round((b ->> 'qty')::numeric * (b ->> 'each')::numeric, 2)) from jsonb_array_elements(e.budget) b), e.spent,
    (select count(*) from public.certificates c where c.event_id = e.id and not c.taken_back)
  from public.events e join public.profiles p on p.id = e.owner_id
  where private.my_role() is not null and e.starts_on between p_from and p_to and e.club_id is not distinct from p_club
    and (e.owner_id = auth.uid() or (p_club is not null and (private.is_office() or (private.my_role() = 'club_head' and p_club = private.my_club()))))
  order by e.starts_on, e.created_at limit 500 $$;
revoke execute on function public.events_between(uuid, date, date) from public, anon;
grant execute on function public.events_between(uuid, date, date) to authenticated;

-- A certificate somebody designed elsewhere: a picture of it, and where each person's details go on top. Sizes are millimetres on the printed page.
create table public.certificate_designs (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  name text not null check (length(trim(name)) between 1 and 120),
  path text not null, width numeric(5, 1) not null check (width between 50 and 297), height numeric(5, 1) not null check (height between 50 and 297),
  items jsonb not null default '[]' check (jsonb_typeof(items) = 'array' and jsonb_array_length(items) <= 12 and pg_column_size(items) < 8000),
  created_at timestamptz not null default now()
);
create index on public.certificate_designs (owner_id, created_at);
alter table public.certificate_designs enable row level security;
revoke all on public.certificate_designs from anon, authenticated;
grant select, delete, update (name, items) on public.certificate_designs to authenticated; -- The server adds them, once it has checked the picture.
grant all on public.certificate_designs to service_role;
create policy "own" on public.certificate_designs for all to authenticated
  using (owner_id = (select auth.uid()) and (select private.my_role()) is not null) with check (owner_id = (select auth.uid()));
-- Empty means letterly's own design.
alter table public.events add column design_id uuid references public.certificate_designs(id) on delete set null;
create index on public.events (design_id);
grant update (design_id) on public.events to authenticated;
