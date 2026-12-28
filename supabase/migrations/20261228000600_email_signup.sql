-- Joining with an email and password, for people without a Google account. It has its own switch, because the
-- confirmation emails only reach everyone once the college has connected a mailbox to send them from.

alter table public.institution add column email_signup boolean not null default false;

create or replace function private.on_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
declare invited boolean; address text := lower(coalesce(new.email, '')); called text;
begin
  delete from private.expected_accounts where email = address and at > now() - interval '2 minutes';
  invited := found;
  -- app_meta_data is written by the sign-in service, never by the person signing up. Google has checked the address;
  -- with a password, nobody gets in until they open the link sent to it.
  if not invited and not (address <> '' and exists (select 1 from public.institution where open_signup
        and (new.raw_app_meta_data ->> 'provider' = 'google' or (email_signup and new.raw_app_meta_data ->> 'provider' = 'email'))) and exists (select 1 from public.profiles)) then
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
