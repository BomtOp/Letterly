-- A letter can be addressed to a post that is typed in, such as The Principal, when nobody in the directory fits.

alter table public.documents add column recipient_to text not null default ''
  check (length(recipient_to) <= 160 and recipient_to = trim(recipient_to));
grant insert (recipient_to), update (recipient_to) on public.documents to authenticated;

create or replace function private.build_context(d public.documents) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  i public.institution; dep public.departments; clb public.clubs; clb2 public.clubs; r public.people; o public.profiles;
  signatories jsonb; extras jsonb;
begin
  select * into i from public.institution;
  select * into dep from public.departments where id = d.department_id;
  select * into clb from public.clubs where id = d.club_id;
  select * into clb2 from public.clubs where id = d.club2_id;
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
    'club2', case when clb2.id is not null then jsonb_build_object('name', clb2.name, 'code', clb2.code, 'logo', private.asset_json(clb2.logo_asset_id)) end,
    'recipient', case when r.id is not null then jsonb_build_object('name', r.name, 'designation', r.designation,
      'department', (select x.name from public.departments x where x.id = r.department_id))
      when d.recipient_to <> '' then jsonb_build_object('name', '', 'designation', d.recipient_to, 'department', null) end,
    'sender', jsonb_build_object('name', o.full_name, 'roll_no', o.roll_no, 'designation', o.designation, 'year_section', o.year_section,
      'email', o.email, 'phone', o.phone, 'department', (select x.name from public.departments x where x.id = o.department_id)),
    'signatories', signatories,
    'assets', extras);
end $$;

create or replace function private.snapshot(doc uuid, label text) returns int
language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  update public.documents set version = version + 1 where id = doc returning version into n;
  insert into public.document_versions (document_id, version, label, snapshot, created_by, created_by_name)
  select d.id, n, coalesce(label, ''), jsonb_build_object('title', d.title, 'content', d.content, 'plain_text', d.plain_text,
      'field_values', d.field_values, 'layout', d.layout, 'context', d.context, 'recipient_id', d.recipient_id, 'recipient_to', d.recipient_to,
      'letterhead_id', d.letterhead_id, 'doc_date', d.doc_date, 'ref_no', d.ref_no),
    auth.uid(), coalesce((select full_name from public.profiles where id = auth.uid()), '')
  from public.documents d where d.id = doc;
  return n;
end $$;

create or replace function public.restore_version(p_document uuid, p_version int) returns void
language plpgsql security definer set search_path = '' as $$
declare s jsonb;
begin
  perform private.own_draft(p_document);
  select snapshot into s from public.document_versions where document_id = p_document and version = p_version;
  if s is null then raise exception 'That version no longer exists.'; end if;
  perform private.snapshot(p_document, 'Before going back to version ' || p_version);
  update public.documents set title = s ->> 'title', content = s -> 'content', plain_text = s ->> 'plain_text',
    field_values = s -> 'field_values', layout = s -> 'layout', doc_date = (s ->> 'doc_date')::date,
    recipient_id = (select id from public.people where id = (s ->> 'recipient_id')::uuid), recipient_to = coalesce(s ->> 'recipient_to', ''),
    letterhead_id = (select id from public.letterheads where id = (s ->> 'letterhead_id')::uuid)
  where id = p_document;
  perform private.log(p_document, 'version_restored', 'Version ' || p_version);
end $$;

create or replace function public.submit_document(p_document uuid) returns void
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
  if d.needs_recipient and d.recipient_id is null and d.recipient_to = '' then raise exception 'Choose who this letter is addressed to.'; end if;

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
