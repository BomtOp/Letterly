-- A Super Admin can open every letter, drafts included, but only read it. People were told their letters were private,
-- so nobody's drafts open up until letterly has shown them that this changed. Letters sent for approval were never hidden.
alter table public.profiles add column told_at timestamptz;
comment on column public.profiles.told_at is 'When this person was shown that a Super Admin can open their letters.';

create function private.told(who uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where id = who and (told_at is not null or role = 'super_admin'))
$$;

create or replace function private.can_view_document(doc uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.documents d
    where d.id = doc and private.my_role() is not null and (
      d.owner_id = auth.uid()
      or (private.is_admin() and private.told(d.owner_id))
      or (d.status <> 'draft' and (
        private.is_office()
        or (private.my_role() = 'hod' and d.department_id = private.my_department())
        or (private.my_role() = 'club_head' and d.club_id = private.my_club())
        or private.is_reviewer(d.id)))))
$$;

create policy "admin reads" on public.documents for select to authenticated
  using ((select private.is_admin()) and private.told(owner_id));

create function public.told_about_admin() returns void
language sql security definer set search_path = '' as $$
  update public.profiles set told_at = now() where id = auth.uid() and active and told_at is null
$$;

-- Who is writing, how much and when. `hidden` counts the drafts of someone who hasn't been told yet.
create function public.everyone() returns table (id uuid, full_name text, email text, role public.app_role, active boolean, letters int, drafts int, hidden int, last_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not coalesce(private.is_admin(), false) then raise exception 'Only a Super Admin can see everyone''s work.'; end if;
  return query select p.id, p.full_name, p.email, p.role, p.active, count(d.id)::int, (count(d.id) filter (where d.status = 'draft'))::int,
      case when private.told(p.id) then 0 else (count(d.id) filter (where d.status = 'draft'))::int end, max(d.updated_at)
    from public.profiles p left join public.documents d on d.owner_id = p.id
    group by p.id order by max(d.updated_at) desc nulls last, p.full_name;
end $$;

revoke execute on function private.told(uuid), public.told_about_admin(), public.everyone() from public, anon;
grant execute on function private.told(uuid), public.told_about_admin(), public.everyone() to authenticated;
