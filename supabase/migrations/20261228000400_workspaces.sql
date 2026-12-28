-- Multi-tenant workspaces: every user gets a Personal workspace, and can create or join Organization/Team workspaces.

create table if not exists public.workspaces (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) between 1 and 120),
  kind text not null default 'personal' check (kind in ('personal', 'team')),
  owner_id uuid references public.profiles on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.workspace_members (
  workspace_id uuid not null references public.workspaces on delete cascade,
  profile_id uuid not null references public.profiles on delete cascade,
  role text not null default 'member' check (role in ('owner', 'admin', 'member')),
  joined_at timestamptz not null default now(),
  primary key (workspace_id, profile_id)
);

alter table public.profiles add column if not exists default_workspace_id uuid references public.workspaces on delete set null;
alter table public.documents add column if not exists workspace_id uuid references public.workspaces on delete set null;
create index if not exists documents_workspace_idx on public.documents (workspace_id, updated_at desc);

alter table public.workspaces enable row level security;
alter table public.workspace_members enable row level security;

create policy workspaces_read on public.workspaces for select to authenticated
  using (owner_id = auth.uid() or exists (select 1 from public.workspace_members m where m.workspace_id = id and m.profile_id = auth.uid()));
create policy workspaces_write on public.workspaces for all to authenticated
  using (owner_id = auth.uid())
  with check (owner_id = auth.uid());

create policy workspace_members_read on public.workspace_members for select to authenticated
  using (profile_id = auth.uid() or exists (select 1 from public.workspaces w where w.id = workspace_id and w.owner_id = auth.uid()));
create policy workspace_members_write on public.workspace_members for all to authenticated
  using (exists (select 1 from public.workspaces w where w.id = workspace_id and w.owner_id = auth.uid()))
  with check (exists (select 1 from public.workspaces w where w.id = workspace_id and w.owner_id = auth.uid()));

-- Automatically create a Personal workspace for every new user.
create or replace function private.ensure_personal_workspace() returns trigger
language plpgsql security definer set search_path = '' as $$
declare ws uuid;
begin
  insert into public.workspaces (name, kind, owner_id)
  values (coalesce(nullif(new.full_name, ''), 'Personal') || '''s Workspace', 'personal', new.id)
  returning id into ws;
  insert into public.workspace_members (workspace_id, profile_id, role) values (ws, new.id, 'owner');
  update public.profiles set default_workspace_id = ws where id = new.id;
  return new;
end $$;

drop trigger if exists on_profile_created_workspace on public.profiles;
create trigger on_profile_created_workspace after insert on public.profiles
  for each row execute function private.ensure_personal_workspace();
