-- Anyone with a Google account can join, once a Super Admin turns it on. They come in as members: they can use the
-- college's header, every club's logo and the shared templates, and they see no letters or people but their own.

alter table public.institution add column open_signup boolean not null default false;

create or replace function private.on_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
declare invited boolean; address text := lower(coalesce(new.email, '')); called text;
begin
  delete from private.expected_accounts where email = address and at > now() - interval '2 minutes';
  invited := found;
  -- app_meta_data is written by the sign-in service, never by the person signing up. Google has checked the address.
  if not invited and not (coalesce(new.raw_app_meta_data ->> 'provider', '') = 'google' and address <> ''
      and coalesce((select open_signup from public.institution), false) and exists (select 1 from public.profiles)) then
    raise exception 'Ask an administrator to add you.';
  end if;
  perform pg_advisory_xact_lock(hashtext('latterly.access'));
  called := left(trim(coalesce(nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''), new.raw_user_meta_data ->> 'name', '')), 120);
  -- Whoever sets Letterly up runs it. People an administrator adds start as students, and everyone else as members.
  insert into public.profiles (id, email, full_name, role)
  values (new.id, address, called, case when not invited then 'member'
    when exists (select 1 from public.profiles) then 'student' else 'super_admin' end::public.app_role);
  return new;
end $$;

create or replace function private.on_document_write() returns trigger
language plpgsql security definer set search_path = '' as $$
declare t public.templates; me public.profiles;
begin
  if tg_op = 'INSERT' then
    select * into me from public.profiles where id = coalesce(auth.uid(), new.owner_id) and active;
    if me.id is null then raise exception 'This account is not active.'; end if;
    select * into t from public.templates where id = new.template_id and not archived;
    if t.id is null then raise exception 'Choose a template to start from.'; end if;
    if not (me.role = any (t.allowed_roles)) then raise exception 'Your role cannot create this kind of document.'; end if;
    if me.role = 'member' and (select count(*) from public.documents where owner_id = me.id) >= 50 then
      raise exception 'You have 50 letters, which is the most one member can keep. Delete one you no longer need.';
    end if;
    new.owner_id := me.id;
    new.status := 'draft';
    new.category := t.category;
    new.fields := t.fields;
    new.needs_recipient := t.needs_recipient;
    new.chain_id := t.chain_id;
    new.department_id := coalesce(new.department_id, me.department_id);
  end if;

  -- The approval route belongs to the college. A member's letter is downloaded and signed by hand.
  if tg_op = 'UPDATE' and new.status = 'submitted' and old.status <> 'submitted'
    and exists (select 1 from public.profiles where id = new.owner_id and role = 'member') then
    raise exception 'Download this letter and have it signed. Only people at the college can send letters for approval.';
  end if;

  if new.status in ('draft', 'rejected') or (tg_op = 'UPDATE' and old.status in ('draft', 'rejected')) then
    select * into me from public.profiles where id = new.owner_id;
    -- Every club's logo is open to everyone. Inside the college, letters still go out under your own department,
    -- because that decides which HOD reads them. Members write for themselves, so any department's logo will do.
    if me.role not in ('super_admin', 'management', 'member') and new.department_id is not null and new.department_id is distinct from me.department_id then
      raise exception 'You can only write for your own department.';
    end if;
    -- The second club only ever stands beside a first one.
    if new.club_id is null or new.club2_id = new.club_id then new.club2_id := null; end if;
    new.context := private.build_context(new);
  end if;
  new.updated_at := now();
  return new;
end $$;

create or replace function public.take_ai_turn(p_daily_limit int) returns boolean
language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  -- AI help is paid for by the college.
  if coalesce(private.my_role(), 'member') = 'member' then return false; end if;
  insert into private.ai_usage (profile_id, used) values (auth.uid(), 1)
    on conflict (profile_id, day) do update set used = private.ai_usage.used + 1 returning used into n;
  return n <= least(p_daily_limit, 500);
end $$;

-- The directory, the photographs in it and the approval routes stay inside the college.
drop policy "read" on public.people;
create policy "read" on public.people for select to authenticated using (coalesce((select private.my_role()) <> 'member', false));
drop policy "read" on public.approval_chains;
create policy "read" on public.approval_chains for select to authenticated using (coalesce((select private.my_role()) <> 'member', false));
create policy "not for members" on public.assets as restrictive for select to authenticated
  using (coalesce((select private.my_role()) <> 'member', false) or kind not in ('photo', 'signature'));

-- Everyone can use the letterheads and the club and event letters. Certificates and staff notices stay with staff.
update public.templates set allowed_roles = allowed_roles || 'student'::public.app_role
  where not 'student' = any (allowed_roles) and category <> 'certificate' and (collection = 'letterhead' or 'club_head' = any (allowed_roles));
update public.templates set allowed_roles = allowed_roles || 'member'::public.app_role
  where 'student' = any (allowed_roles) and not 'member' = any (allowed_roles) and department_id is null and club_id is null;
