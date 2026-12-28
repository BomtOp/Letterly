-- A page can be rewritten so that it no longer uses every blank its template came with. Only those still on it are asked for.
create or replace function public.submit_document(p_document uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  d public.documents; o public.profiles; f jsonb; step jsonb; steps jsonb; n int := 0; waiting int := 0; chain uuid;
  s_role public.app_role; s_profile uuid; s_scope text; mine boolean;
begin
  d := private.own_draft(p_document);
  select * into o from public.profiles where id = d.owner_id;

  for f in select * from jsonb_array_elements(d.fields) loop
    if coalesce((f ->> 'required')::boolean, false)
        and jsonb_path_exists(d.content, '$.** ? (@.type == "field" && @.attrs.key == $k)', jsonb_build_object('k', f ->> 'key')) and length(trim(coalesce(d.field_values ->> (f ->> 'key'), ''))) = 0 then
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
