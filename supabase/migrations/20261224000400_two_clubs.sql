-- Two clubs can write one letter together. The first club's people approve it, as before.

alter table public.documents add column club2_id uuid references public.clubs on delete set null;
create index on public.documents (club2_id);
grant insert (club2_id), update (club2_id) on public.documents to authenticated;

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
      'department', (select x.name from public.departments x where x.id = r.department_id)) end,
    'sender', jsonb_build_object('name', o.full_name, 'roll_no', o.roll_no, 'designation', o.designation, 'year_section', o.year_section,
      'email', o.email, 'phone', o.phone, 'department', (select x.name from public.departments x where x.id = o.department_id)),
    'signatories', signatories,
    'assets', extras);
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
    -- The second club only ever stands beside a first one, so nobody can write for a club that isn't theirs alone.
    if new.club_id is null or new.club2_id = new.club_id then new.club2_id := null; end if;
    new.context := private.build_context(new);
  end if;
  new.updated_at := now();
  return new;
end $$;
