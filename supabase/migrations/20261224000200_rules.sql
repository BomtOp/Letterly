-- Latterly: who may do what.

/* ---------- who is asking ---------- */

create function private.my_role() returns public.app_role
language sql stable security definer set search_path = '' as
$$ select role from public.profiles where id = auth.uid() and active $$;

create function private.my_department() returns uuid
language sql stable security definer set search_path = '' as
$$ select department_id from public.profiles where id = auth.uid() and active $$;

create function private.my_club() returns uuid
language sql stable security definer set search_path = '' as
$$ select club_id from public.profiles where id = auth.uid() and active $$;

create function private.is_admin() returns boolean
language sql stable security definer set search_path = '' as
$$ select coalesce(private.my_role() = 'super_admin', false) $$;

create function private.is_office() returns boolean
language sql stable security definer set search_path = '' as
$$ select coalesce(private.my_role() in ('super_admin', 'management'), false) $$;

-- Does this person hold this review step for this document?
create function private.holds_step(p public.profiles, role public.app_role, scope text, profile_id uuid, dept uuid, club uuid)
returns boolean language sql immutable set search_path = '' as $$
  select p.active and case
    when holds_step.profile_id is not null then p.id = holds_step.profile_id
    else p.role = holds_step.role and case holds_step.scope
      when 'department' then p.department_id = dept
      when 'club' then p.club_id = club
      else true end
  end
$$;

create function private.is_reviewer(doc uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.approvals a
    join public.documents d on d.id = a.document_id
    join public.profiles p on p.id = auth.uid()
    where a.document_id = doc and a.round = d.round
      and a.status in ('pending', 'approved', 'rejected')
      and (a.acted_by = p.id or coalesce(private.holds_step(p, a.role, a.scope, a.profile_id, d.department_id, d.club_id), false)))
$$;

create function private.can_view_document(doc uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.documents d
    where d.id = doc and private.my_role() is not null and (
      d.owner_id = auth.uid()
      or (d.status <> 'draft' and (
        private.is_office()
        or (private.my_role() = 'hod' and d.department_id = private.my_department())
        or (private.my_role() = 'club_head' and d.club_id = private.my_club())
        or private.is_reviewer(d.id)))))
$$;

create function private.can_edit_template(dept uuid, club uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.is_office()
    or (private.my_role() = 'hod' and dept is not null and dept = private.my_department())
    or (private.my_role() = 'club_head' and club is not null and club = private.my_club())
$$;

/* ---------- accounts ---------- */

create function private.on_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  -- Latterly is private: an account can only be made for an address the server has just asked for.
  delete from private.expected_accounts where email = lower(new.email) and at > now() - interval '2 minutes';
  if not found then raise exception 'Ask an administrator to add you.'; end if;
  perform pg_advisory_xact_lock(hashtext('latterly.access'));
  -- Whoever sets Latterly up runs it. Everyone after that starts as a student until an administrator says otherwise.
  insert into public.profiles (id, email, full_name, role)
  values (new.id, lower(coalesce(new.email, '')), left(trim(coalesce(new.raw_user_meta_data ->> 'full_name', '')), 120),
    case when exists (select 1 from public.profiles) then 'student' else 'super_admin' end::public.app_role);
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function private.on_new_user();

create function public.expect_account(p_email text) returns void
language sql security definer set search_path = '' as $$
  insert into private.expected_accounts (email) values (lower(trim(p_email))) on conflict (email) do update set at = now()
$$;

create function public.complete_profile(p_full_name text, p_roll_no text, p_designation text, p_year_section text, p_phone text, p_department_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if private.my_role() is null then raise exception 'This account is not active.'; end if;
  if length(trim(p_full_name)) = 0 then raise exception 'Enter your name.'; end if;
  update public.profiles set
    full_name = trim(p_full_name), roll_no = trim(p_roll_no), designation = trim(p_designation),
    year_section = trim(p_year_section), phone = trim(p_phone),
    -- Chosen once. After that only an administrator can move someone.
    department_id = coalesce(department_id, p_department_id)
  where id = auth.uid();
end $$;

create function public.set_profile_access(p_id uuid, p_role public.app_role, p_department_id uuid, p_club_id uuid, p_active boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_admin() then raise exception 'Only a Super Admin can change access.'; end if;
  perform pg_advisory_xact_lock(hashtext('latterly.access'));
  update public.profiles set role = p_role, department_id = p_department_id, club_id = p_club_id, active = p_active where id = p_id;
  if not found then raise exception 'That person no longer exists.'; end if;
  if not exists (select 1 from public.profiles where role = 'super_admin' and active) then
    raise exception 'Latterly needs at least one active Super Admin.';
  end if;
end $$;

/* ---------- what a document knows about the college ---------- */

create function private.asset_json(asset uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', id, 'name', name, 'path', path, 'w', width, 'h', height)
  from public.assets where id = asset and bucket = 'brand' and not archived
$$;

create function private.build_context(d public.documents) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  i public.institution; dep public.departments; clb public.clubs; r public.people; o public.profiles;
  signatories jsonb; extras jsonb;
begin
  select * into i from public.institution;
  select * into dep from public.departments where id = d.department_id;
  select * into clb from public.clubs where id = d.club_id;
  select * into r from public.people where id = d.recipient_id and active;
  select * into o from public.profiles where id = d.owner_id;

  select coalesce(jsonb_agg(case
      when s ->> 'person_id' = 'sender' then jsonb_build_object('person_id', 'sender', 'name', o.full_name,
        'line', coalesce(nullif(o.designation, ''), nullif(o.roll_no, ''), ''))
      -- A space for whoever holds an office, filled when that review step is approved.
      when coalesce(s ->> 'role', '') <> '' then jsonb_build_object('person_id', 'role:' || (s ->> 'role'), 'name', '', 'line', left(s ->> 'label', 80))
      else (select jsonb_build_object('person_id', p.id, 'name', p.name, 'line', p.designation)
            from public.people p where p.id::text = s ->> 'person_id' and p.active)
    end order by n), '[]') into signatories
  from jsonb_array_elements(case when jsonb_typeof(d.layout -> 'signatures') = 'array' then d.layout -> 'signatures' else '[]' end) with ordinality as t(s, n);

  select coalesce(jsonb_object_agg(a.id, private.asset_json(a.id)), '{}') into extras
  from public.assets a where a.bucket = 'brand' and not a.archived and a.id::text in (
    select m ->> 'asset_id' from jsonb_array_elements(case when jsonb_typeof(d.layout -> 'marks') = 'array' then d.layout -> 'marks' else '[]' end) m);

  return jsonb_build_object(
    'institution', jsonb_build_object('name', i.name, 'short_name', i.short_name, 'address', i.address, 'city', i.city,
      'phone', i.phone, 'email', i.email, 'website', i.website),
    'letterhead', private.asset_json(coalesce(
      (select a.id from public.assets a where a.id::text = d.layout ->> 'letterhead_asset_id' and a.kind = 'letterhead'), i.letterhead_asset_id)),
    'college_logo', private.asset_json(i.logo_asset_id),
    'department', case when dep.id is not null then jsonb_build_object('name', dep.name, 'code', dep.code, 'logo', private.asset_json(dep.logo_asset_id)) end,
    'club', case when clb.id is not null then jsonb_build_object('name', clb.name, 'code', clb.code, 'logo', private.asset_json(clb.logo_asset_id)) end,
    'recipient', case when r.id is not null then jsonb_build_object('name', r.name, 'designation', r.designation,
      'department', (select x.name from public.departments x where x.id = r.department_id)) end,
    'sender', jsonb_build_object('name', o.full_name, 'roll_no', o.roll_no, 'designation', o.designation, 'year_section', o.year_section,
      'email', o.email, 'phone', o.phone, 'department', (select x.name from public.departments x where x.id = o.department_id)),
    'signatories', signatories,
    'assets', extras);
end $$;

/* ---------- documents: guard every write ---------- */

create function private.on_document_write() returns trigger
language plpgsql security definer set search_path = '' as $$
declare t public.templates; me public.profiles;
begin
  if tg_op = 'INSERT' then
    select * into me from public.profiles where id = coalesce(auth.uid(), new.owner_id) and active;
    if me.id is null then raise exception 'This account is not active.'; end if;
    select * into t from public.templates where id = new.template_id and not archived;
    if t.id is null then raise exception 'Choose a template to start from.'; end if;
    if not (me.role = any (t.allowed_roles)) then raise exception 'Your role cannot create this kind of document.'; end if;
    new.owner_id := me.id;
    new.status := 'draft';
    new.category := t.category;
    new.fields := t.fields;
    new.needs_recipient := t.needs_recipient;
    new.chain_id := t.chain_id;
    new.department_id := coalesce(new.department_id, me.department_id);
  end if;

  if new.status in ('draft', 'rejected') or (tg_op = 'UPDATE' and old.status in ('draft', 'rejected')) then
    select * into me from public.profiles where id = new.owner_id;
    -- Letters go out under your own department and club, unless you work in the office.
    if me.role not in ('super_admin', 'management') then
      if new.department_id is not null and new.department_id is distinct from me.department_id then
        raise exception 'You can only write for your own department.';
      end if;
      if me.role in ('student', 'club_head') and new.club_id is not null and new.club_id is distinct from me.club_id then
        raise exception 'You can only write for your own club.';
      end if;
    end if;
    new.context := private.build_context(new);
  end if;
  new.updated_at := now();
  return new;
end $$;
create trigger document_write before insert or update on public.documents
  for each row execute function private.on_document_write();

create function private.log(doc uuid, action text, detail text default '') returns void
language sql security definer set search_path = '' as $$
  insert into public.document_events (document_id, actor_id, actor_name, action, detail)
  select doc, auth.uid(), coalesce((select full_name from public.profiles where id = auth.uid()), ''), action, coalesce(detail, '')
$$;

create function private.on_document_created() returns trigger
language plpgsql security definer set search_path = '' as $$
begin perform private.log(new.id, 'created'); return new; end $$;
create trigger document_created after insert on public.documents
  for each row execute function private.on_document_created();

create function private.snapshot(doc uuid, label text) returns int
language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  update public.documents set version = version + 1 where id = doc returning version into n;
  insert into public.document_versions (document_id, version, label, snapshot, created_by, created_by_name)
  select d.id, n, coalesce(label, ''), jsonb_build_object('title', d.title, 'content', d.content, 'plain_text', d.plain_text,
      'field_values', d.field_values, 'layout', d.layout, 'context', d.context, 'recipient_id', d.recipient_id,
      'letterhead_id', d.letterhead_id, 'doc_date', d.doc_date, 'ref_no', d.ref_no),
    auth.uid(), coalesce((select full_name from public.profiles where id = auth.uid()), '')
  from public.documents d where d.id = doc;
  return n;
end $$;

-- The caller's own draft, locked for the rest of the transaction.
create function private.own_draft(doc uuid) returns public.documents
language plpgsql security definer set search_path = '' as $$
declare d public.documents;
begin
  select * into d from public.documents where id = doc and owner_id = auth.uid() for update;
  if d.id is null or private.my_role() is null then raise exception 'You can only change your own documents.'; end if;
  if d.status not in ('draft', 'rejected') then raise exception 'This document is no longer a draft.'; end if;
  return d;
end $$;

create function public.save_version(p_document uuid, p_label text default '') returns int
language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  perform private.own_draft(p_document);
  n := private.snapshot(p_document, left(trim(p_label), 120));
  perform private.log(p_document, 'version_saved', 'Version ' || n);
  return n;
end $$;

create function public.restore_version(p_document uuid, p_version int) returns void
language plpgsql security definer set search_path = '' as $$
declare s jsonb;
begin
  perform private.own_draft(p_document);
  select snapshot into s from public.document_versions where document_id = p_document and version = p_version;
  if s is null then raise exception 'That version no longer exists.'; end if;
  perform private.snapshot(p_document, 'Before going back to version ' || p_version);
  update public.documents set title = s ->> 'title', content = s -> 'content', plain_text = s ->> 'plain_text',
    field_values = s -> 'field_values', layout = s -> 'layout', doc_date = (s ->> 'doc_date')::date,
    recipient_id = (select id from public.people where id = (s ->> 'recipient_id')::uuid),
    letterhead_id = (select id from public.letterheads where id = (s ->> 'letterhead_id')::uuid)
  where id = p_document;
  perform private.log(p_document, 'version_restored', 'Version ' || p_version);
end $$;

/* ---------- the approval route ---------- */

create function public.submit_document(p_document uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  d public.documents; o public.profiles; f jsonb; step jsonb; steps jsonb; n int := 0; waiting int := 0; chain uuid;
  s_role public.app_role; s_profile uuid; s_scope text; mine boolean;
begin
  d := private.own_draft(p_document);
  select * into o from public.profiles where id = d.owner_id;

  for f in select * from jsonb_array_elements(d.fields) loop
    if coalesce((f ->> 'required')::boolean, false) and length(trim(coalesce(d.field_values ->> (f ->> 'key'), ''))) = 0 then
      raise exception 'Fill in "%" before you submit.', f ->> 'label';
    end if;
  end loop;
  if d.needs_recipient and d.recipient_id is null then raise exception 'Choose who this letter is addressed to.'; end if;

  select c.id, c.steps into chain, steps from public.approval_chains c where c.id = d.chain_id;
  if chain is null then select c.id, c.steps into chain, steps from public.approval_chains c where c.is_default; end if;
  if chain is null then raise exception 'No approval route is set up yet. Ask an administrator to add one.'; end if;

  d.round := d.round + 1;
  for step in select * from jsonb_array_elements(steps) loop
    n := n + 1;
    s_role := nullif(step ->> 'role', '')::public.app_role;
    s_profile := nullif(step ->> 'profile_id', '')::uuid;
    s_scope := coalesce(nullif(step ->> 'scope', ''), 'college');
    -- Nobody reviews their own document: their own step is passed over, on the record.
    mine := coalesce(private.holds_step(o, s_role, s_scope, s_profile, d.department_id, d.club_id), false);
    if not mine then
      if not exists (select 1 from public.profiles p where p.id <> d.owner_id
          and private.holds_step(p, s_role, s_scope, s_profile, d.department_id, d.club_id)) then
        raise exception 'Nobody is set up to review the "%" step. Ask an administrator to give someone that role.', step ->> 'name';
      end if;
      waiting := waiting + 1;
    end if;
    insert into public.approvals (document_id, round, position, name, role, scope, profile_id, status)
    values (d.id, d.round, n, coalesce(nullif(step ->> 'name', ''), 'Review'), s_role, s_scope, s_profile,
      case when mine then 'skipped' else 'pending' end::public.approval_status);
  end loop;
  if n > 0 and waiting = 0 then
    raise exception 'Every step on this route is yours, so nobody else would review it. Ask an administrator to add a reviewer.';
  end if;

  update public.documents set status = case when n = 0 then 'approved' else 'submitted' end::public.doc_status,
    chain_id = chain, round = d.round, submitted_at = now(), approved_at = case when n = 0 then now() end where id = d.id;
  perform private.snapshot(d.id, 'Submitted');
  perform private.log(d.id, 'submitted');
  if n = 0 then perform private.log(d.id, 'approved', 'This route needs no review.'); end if;
end $$;

create function public.withdraw_document(p_document uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare d public.documents;
begin
  select * into d from public.documents where id = p_document and owner_id = auth.uid() for update;
  if d.id is null then raise exception 'You can only withdraw your own documents.'; end if;
  if d.status not in ('submitted', 'under_review') then raise exception 'This document is not waiting for review.'; end if;
  update public.approvals set status = 'withdrawn' where document_id = d.id and round = d.round and status = 'pending';
  update public.documents set status = 'draft' where id = d.id;
  perform private.log(d.id, 'withdrawn');
end $$;

create function private.current_step(d public.documents) returns public.approvals
language sql stable security definer set search_path = '' as $$
  select a.* from public.approvals a where a.document_id = d.id and a.round = d.round and a.status = 'pending' order by a.position limit 1
$$;

create function public.start_review(p_document uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare d public.documents; a public.approvals; me public.profiles;
begin
  select * into d from public.documents where id = p_document for update;
  if d.status is distinct from 'submitted' or d.owner_id = auth.uid() then return; end if;
  a := private.current_step(d);
  select * into me from public.profiles where id = auth.uid();
  if not coalesce(private.holds_step(me, a.role, a.scope, a.profile_id, d.department_id, d.club_id), false) then return; end if;
  update public.documents set status = 'under_review' where id = d.id;
  perform private.log(d.id, 'review_started', a.name);
end $$;

create function public.decide_document(p_document uuid, p_approve boolean, p_comment text default '') returns void
language plpgsql security definer set search_path = '' as $$
declare d public.documents; a public.approvals; me public.profiles; holds boolean; note text := left(trim(coalesce(p_comment, '')), 2000);
begin
  select * into d from public.documents where id = p_document for update;
  select * into me from public.profiles where id = auth.uid() and active;
  if d.id is null or me.id is null then raise exception 'You cannot review this document.'; end if;
  if d.status not in ('submitted', 'under_review') then raise exception 'This document is not waiting for review.'; end if;
  if d.owner_id = me.id then raise exception 'You cannot review your own document.'; end if;
  a := private.current_step(d);
  holds := coalesce(private.holds_step(me, a.role, a.scope, a.profile_id, d.department_id, d.club_id), false);
  if not holds and me.role <> 'super_admin' then raise exception 'It is not your turn to review this document.'; end if;
  if not p_approve and note = '' then raise exception 'Say what needs to change, so the writer can fix it.'; end if;

  update public.approvals set status = case when p_approve then 'approved' else 'rejected' end::public.approval_status,
    acted_by = me.id, acted_by_name = me.full_name, override = not holds, comment = note, acted_at = now() where id = a.id;
  perform private.log(d.id, case when p_approve then 'step_approved' else 'rejected' end,
    a.name || case when not holds then ' (by a Super Admin)' else '' end || case when note <> '' then ': ' || note else '' end);

  if not p_approve then
    update public.approvals set status = 'withdrawn' where document_id = d.id and round = d.round and status = 'pending';
    update public.documents set status = 'rejected' where id = d.id;
  elsif exists (select 1 from public.approvals where document_id = d.id and round = d.round and status = 'pending') then
    update public.documents set status = 'under_review' where id = d.id;
  else
    update public.documents set status = 'approved', approved_at = now() where id = d.id;
    perform private.log(d.id, 'approved');
  end if;
end $$;

create function private.can_issue(d public.documents) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.is_office()
    or (private.my_role() = 'hod' and d.department_id = private.my_department())
    or (private.my_role() = 'faculty' and d.owner_id = auth.uid())
$$;

create function public.issue_document(p_document uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare d public.documents; i public.institution; unit text; yr text; key text; n int; ref text;
begin
  select * into d from public.documents where id = p_document for update;
  if d.id is null or not coalesce(private.can_issue(d), false) then raise exception 'You cannot issue this document.'; end if;
  if d.status <> 'approved' then raise exception 'Only approved documents can be issued.'; end if;
  select * into i from public.institution;
  unit := coalesce(d.context -> 'club' ->> 'code', d.context -> 'department' ->> 'code', 'OFFICE');
  yr := to_char(now(), 'YYYY');
  key := unit || '/' || yr;
  insert into private.ref_counters (scope, last) values (key, 1)
    on conflict (scope) do update set last = private.ref_counters.last + 1 returning last into n;
  ref := replace(replace(replace(replace(i.ref_format, '{COLLEGE}', i.short_name), '{UNIT}', unit), '{YEAR}', yr), '{SEQ}', lpad(n::text, 4, '0'));
  ref := trim(both '/- ' from ref);
  update public.documents set status = 'issued', issued_at = now(), ref_no = ref where id = d.id;
  perform private.snapshot(d.id, 'Issued');
  perform private.log(d.id, 'issued', ref);
  return ref;
end $$;

-- The first review step that nobody holds yet, or null when the whole route is staffed. A small group may only have
-- some of its reviewers on Latterly; until then a document is printed and signed by hand.
create function private.unstaffed_step(d public.documents) returns text
language sql stable security definer set search_path = '' as $$
  select s ->> 'name' from public.approval_chains c, jsonb_array_elements(c.steps) with ordinality as t(s, n)
  where c.id = coalesce(d.chain_id, (select id from public.approval_chains where is_default))
    and not exists (select 1 from public.profiles p where private.holds_step(p, nullif(s ->> 'role', '')::public.app_role,
      coalesce(nullif(s ->> 'scope', ''), 'college'), nullif(s ->> 'profile_id', '')::uuid, d.department_id, d.club_id))
  order by n limit 1
$$;

-- What the person looking at a document may do with it, worked out in one place.
create function public.document_abilities(p_document uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare d public.documents; a public.approvals; me public.profiles; open boolean;
begin
  if not private.can_view_document(p_document) then return '{}'; end if;
  select * into d from public.documents where id = p_document;
  select * into me from public.profiles where id = auth.uid();
  a := private.current_step(d);
  open := d.status in ('submitted', 'under_review') and d.owner_id <> me.id;
  return jsonb_build_object(
    'edit', d.owner_id = me.id and d.status in ('draft', 'rejected'),
    'unstaffed', case when d.status in ('draft', 'rejected') then private.unstaffed_step(d) end,
    'withdraw', d.owner_id = me.id and d.status in ('submitted', 'under_review'),
    'review', open and coalesce(private.holds_step(me, a.role, a.scope, a.profile_id, d.department_id, d.club_id), false),
    'override', open and me.role = 'super_admin',
    'issue', d.status = 'approved' and coalesce(private.can_issue(d), false));
end $$;

-- Documents waiting for the person asking.
create function public.my_reviews() returns setof public.documents
language sql stable security definer set search_path = '' as $$
  select d.* from public.documents d
  join public.profiles me on me.id = auth.uid()
  cross join lateral private.current_step(d) a
  where d.status in ('submitted', 'under_review') and d.owner_id <> me.id
    and private.holds_step(me, a.role, a.scope, a.profile_id, d.department_id, d.club_id)
  order by d.submitted_at
$$;

create function public.take_ai_turn(p_daily_limit int) returns boolean
language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  if private.my_role() is null then return false; end if;
  insert into private.ai_usage (profile_id, used) values (auth.uid(), 1)
    on conflict (profile_id, day) do update set used = private.ai_usage.used + 1 returning used into n;
  return n <= least(p_daily_limit, 500);
end $$;

create function private.touch() returns trigger language plpgsql set search_path = '' as
$$ begin new.updated_at := now(); return new; end $$;
create trigger template_touch before update on public.templates for each row execute function private.touch();
create trigger institution_touch before update on public.institution for each row execute function private.touch();

/* ---------- row level security ---------- */

do $$ declare t text; begin
  foreach t in array array['institution','departments','clubs','profiles','assets','people','approval_chains','letterheads','templates','documents','document_versions','document_files','approvals','document_events'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select on public.%I to authenticated', t);
    execute format('grant all on public.%I to service_role', t);
  end loop;
end $$;

-- Set up by administrators, read by everyone who is signed in.
do $$ declare t text; begin
  foreach t in array array['departments','clubs','people','approval_chains','letterheads'] loop
    execute format('create policy "read" on public.%I for select to authenticated using ((select private.my_role()) is not null)', t);
    execute format('create policy "add" on public.%I for insert to authenticated with check ((select private.is_office()))', t);
    execute format('create policy "change" on public.%I for update to authenticated using ((select private.is_office())) with check ((select private.is_office()))', t);
    execute format('create policy "remove" on public.%I for delete to authenticated using ((select private.is_office()))', t);
    execute format('grant insert, update, delete on public.%I to authenticated', t);
  end loop;
end $$;

create policy "read" on public.institution for select to authenticated using ((select private.my_role()) is not null);
create policy "change" on public.institution for update to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));
grant update on public.institution to authenticated;

create policy "read" on public.profiles for select to authenticated
  using (id = (select auth.uid()) or (select private.my_role()) in ('super_admin', 'management', 'hod', 'faculty'));

-- Files are added through the server, which checks and re-encodes them first.
create policy "read" on public.assets for select to authenticated using (
  (select private.my_role()) is not null and (kind <> 'signature' or (select private.is_office())
    or exists (select 1 from public.people p where p.signature_asset_id = assets.id and p.profile_id = (select auth.uid()))));

create policy "read" on public.templates for select to authenticated using (
  (select private.my_role()) is not null and (
    (department_id is null and club_id is null) or (select private.is_office())
    or department_id = (select private.my_department()) or club_id = (select private.my_club())));
create policy "add" on public.templates for insert to authenticated with check (private.can_edit_template(department_id, club_id));
create policy "change" on public.templates for update to authenticated
  using (private.can_edit_template(department_id, club_id)) with check (private.can_edit_template(department_id, club_id));
grant insert, update on public.templates to authenticated;

create policy "read" on public.documents for select to authenticated using (
  (select private.my_role()) is not null and (
    owner_id = (select auth.uid())
    or (status <> 'draft' and (
      (select private.is_office())
      or ((select private.my_role()) = 'hod' and department_id = (select private.my_department()))
      or ((select private.my_role()) = 'club_head' and club_id = (select private.my_club()))
      or private.is_reviewer(id)))));
create policy "start" on public.documents for insert to authenticated with check (owner_id = (select auth.uid()) and status = 'draft');
create policy "write drafts" on public.documents for update to authenticated
  using (owner_id = (select auth.uid()) and status in ('draft', 'rejected')) with check (owner_id = (select auth.uid()) and status in ('draft', 'rejected'));
create policy "delete drafts" on public.documents for delete to authenticated
  using (owner_id = (select auth.uid()) and status = 'draft' and round = 0);
grant insert (template_id, title, content, plain_text, field_values, layout, recipient_id, department_id, club_id, letterhead_id, doc_date) on public.documents to authenticated;
grant update (title, content, plain_text, field_values, layout, recipient_id, department_id, club_id, letterhead_id, doc_date) on public.documents to authenticated;
grant delete on public.documents to authenticated;

create policy "read" on public.document_versions for select to authenticated using (private.can_view_document(document_id));
create policy "read" on public.document_files for select to authenticated using (private.can_view_document(document_id));
create policy "read" on public.approvals for select to authenticated using (private.can_view_document(document_id));
create policy "read" on public.document_events for select to authenticated using (private.can_view_document(document_id));

/* ---------- functions people may call ---------- */

revoke execute on all functions in schema public from public, anon, authenticated;
revoke execute on all functions in schema private from public, anon, authenticated;
grant execute on function private.my_role(), private.my_department(), private.my_club(), private.is_admin(), private.is_office(),
  private.is_reviewer(uuid), private.can_view_document(uuid), private.can_edit_template(uuid, uuid) to authenticated;
grant execute on function
  public.complete_profile(text, text, text, text, text, uuid),
  public.set_profile_access(uuid, public.app_role, uuid, uuid, boolean),
  public.save_version(uuid, text), public.restore_version(uuid, int), public.submit_document(uuid), public.withdraw_document(uuid),
  public.start_review(uuid), public.decide_document(uuid, boolean, text), public.issue_document(uuid),
  public.document_abilities(uuid), public.my_reviews(), public.take_ai_turn(int) to authenticated;
grant execute on all functions in schema private to service_role;
grant execute on function public.expect_account(text) to service_role;

/* ---------- files ---------- */

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('brand', 'brand', true, 8388608, '{image/png}'),
  ('people', 'people', false, 8388608, '{image/png}'),
  ('signatures', 'signatures', false, 8388608, '{image/png}'),
  ('documents', 'documents', false, 8388608, '{image/jpeg}')
on conflict (id) do nothing;
-- No storage policies for signed-in users: the server uploads after its own checks, and hands out photos by short-lived link.
