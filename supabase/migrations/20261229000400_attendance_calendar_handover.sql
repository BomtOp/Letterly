-- Who came to an event, one row for each person and day. They sign in from their own phones, or the organiser adds them.
create table public.attendance (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  day date not null default (now() at time zone 'Asia/Kolkata')::date,
  name text not null check (length(trim(name)) between 1 and 120),
  roll text not null check (length(trim(roll)) between 1 and 40),
  section text not null default '' check (length(section) <= 60),
  pass text unique, -- The scan somebody signed in with. One scan is good for one person. Empty means the organiser added them.
  created_at timestamptz not null default now()
);
create unique index attendance_once on public.attendance (event_id, day, upper(roll));
alter table public.attendance enable row level security;
revoke all on public.attendance from anon, authenticated;
grant select (id, event_id, day, name, roll, section, created_at), delete on public.attendance to authenticated;
grant insert (event_id, day, name, roll, section) on public.attendance to authenticated;
grant all on public.attendance to service_role;
create function private.runs_event(p_event uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.events e where e.id = p_event and e.owner_id = auth.uid() and private.may_certify(e.club_id)) $$;
revoke execute on function private.runs_event(uuid) from public, anon;
grant execute on function private.runs_event(uuid) to authenticated;
create policy "see" on public.attendance for select to authenticated using (exists (select 1 from public.events e where e.id = event_id and e.owner_id = (select auth.uid())));
create policy "remove" on public.attendance for delete to authenticated using (exists (select 1 from public.events e where e.id = event_id and e.owner_id = (select auth.uid())));
create policy "add" on public.attendance for insert to authenticated with check (private.runs_event(event_id));

create function private.attendance_room() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.attendance where event_id = new.event_id) >= 3000 then raise exception 'This list is full. It holds 3,000 sign-ins.'; end if;
  return new;
end $$;
create trigger attendance_room before insert on public.attendance for each row execute function private.attendance_room();
-- The headcount is how many different people are on the list, for as long as there is one.
create function private.count_attendance() returns trigger language plpgsql security definer set search_path = '' as $$
declare e uuid := coalesce(new.event_id, old.event_id);
begin
  update public.events set attended = (select nullif(count(distinct upper(roll)), 0) from public.attendance where event_id = e) where id = e;
  return null;
end $$;
create trigger attendance_counted after insert or delete on public.attendance for each row execute function private.count_attendance();
revoke execute on function private.attendance_room() from public, anon, authenticated;
revoke execute on function private.count_attendance() from public, anon, authenticated;

-- The door of an event. The code on the screen is worked out from the secret, so only the server ever reads this.
create table public.event_doors (
  event_id uuid primary key references public.events(id) on delete cascade,
  code text not null unique default substr(replace(gen_random_uuid()::text, '-', ''), 1, 12),
  secret text not null default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''),
  open_until timestamptz not null
);
alter table public.event_doors enable row level security;
revoke all on public.event_doors from anon, authenticated;
grant all on public.event_doors to service_role;

-- The shared calendar: what is on, when and where, for everybody the college added. People who signed up by themselves see only their own events.
alter table public.events add column on_calendar boolean not null default true;
grant insert (on_calendar), update (on_calendar) on public.events to authenticated;
create index on public.events (starts_on);
create function public.calendar_between(p_from date, p_to date)
returns table (id uuid, mine boolean, name text, starts_on date, ends_on date, start_time text, end_time text, venue text, club text, written_by text)
language sql stable security definer set search_path = '' as $$
  select e.id, e.owner_id = auth.uid(), e.name, e.starts_on, e.ends_on, e.start_time, e.end_time, e.venue, coalesce(c.name, ''), p.full_name
  from public.events e join public.profiles p on p.id = e.owner_id left join public.clubs c on c.id = e.club_id
  where e.starts_on <= p_to and coalesce(e.ends_on, e.starts_on) >= p_from
    and (e.owner_id = auth.uid() and private.my_role() is not null or (e.on_calendar and private.my_role() <> 'member' and p.role <> 'member'))
  order by e.starts_on, e.start_time, e.created_at limit 1000 $$;
revoke execute on function public.calendar_between(date, date) from public, anon;
grant execute on function public.calendar_between(date, date) to authenticated;

-- Next year's head takes over a club: its events, with their attendance, certificates and designs. Letters stay with whoever wrote them.
create function public.hand_over_club(p_club uuid, p_from uuid, p_to uuid) returns int
language plpgsql security definer set search_path = '' as $$
declare old public.profiles; new public.profiles; moved uuid[]; n int;
begin
  if not private.is_admin() then raise exception 'Only a Super Admin can hand over a club.'; end if;
  perform pg_advisory_xact_lock(hashtext('latterly.access'));
  if not exists (select 1 from public.clubs where id = p_club) then raise exception 'That club no longer exists.'; end if;
  if p_from = p_to then raise exception 'Choose two different people.'; end if;
  select * into old from public.profiles where id = p_from;
  select * into new from public.profiles where id = p_to and active;
  if old.id is null or new.id is null then raise exception 'Both people need an account, and the new head''s must be open.'; end if;
  if new.role = 'club_head' and new.club_id is distinct from p_club then raise exception '% already heads another club. Hand that one over first.', new.full_name; end if;
  select coalesce(array_agg(id), '{}') into moved from public.events where owner_id = p_from and club_id = p_club;
  n := cardinality(moved);
  if n + (select count(*) from public.events where owner_id = p_to) > 300 then raise exception '% would have more than 300 events, which is the most one person can keep.', new.full_name; end if;
  -- Finished papers stay beside their event where the new head may read them. The rest go back to being the writer's own letters, so that the new head can write theirs.
  update public.documents d set event_id = null, paper = null where d.event_id = any (moved)
    and not (d.status in ('approved', 'issued') and (new.role in ('super_admin', 'management') or (new.role in ('student', 'member', 'club_head') and d.club_id = p_club)));
  -- A design goes along with the events that use it, unless the old head still needs it elsewhere. Then those events go back to letterly's own.
  update public.certificate_designs g set owner_id = p_to where g.owner_id = p_from and exists (select 1 from public.events e where e.design_id = g.id and e.id = any (moved))
    and not exists (select 1 from public.events e where e.design_id = g.id and e.id <> all (moved));
  update public.events e set owner_id = p_to, design_id = (select g.id from public.certificate_designs g where g.id = e.design_id and g.owner_id = p_to) where e.id = any (moved);
  update public.certificates set owner_id = p_to where event_id = any (moved) and owner_id = p_from;
  update public.profiles set club_id = p_club, role = case when role in ('student', 'member') then 'club_head'::public.app_role else role end where id = p_to;
  update public.profiles set club_id = case when club_id = p_club then null else club_id end, role = case when role = 'club_head' and club_id = p_club then 'student'::public.app_role else role end where id = p_from;
  return n;
end $$;
revoke execute on function public.hand_over_club(uuid, uuid, uuid) from public, anon;
grant execute on function public.hand_over_club(uuid, uuid, uuid) to authenticated;
