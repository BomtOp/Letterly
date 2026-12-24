-- The app is called Letterly now, so the one message that names it says so. Nothing else here changes: the lock keeps its
-- old name, because the function that adds accounts takes the same one.

create or replace function public.set_profile_access(p_id uuid, p_role public.app_role, p_department_id uuid, p_club_id uuid, p_active boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_admin() then raise exception 'Only a Super Admin can change access.'; end if;
  perform pg_advisory_xact_lock(hashtext('latterly.access'));
  update public.profiles set role = p_role, department_id = p_department_id, club_id = p_club_id, active = p_active where id = p_id;
  if not found then raise exception 'That person no longer exists.'; end if;
  if not exists (select 1 from public.profiles where role = 'super_admin' and active) then
    raise exception 'Letterly needs at least one active Super Admin.';
  end if;
end $$;
