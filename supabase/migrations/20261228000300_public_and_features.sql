-- Open public signup + comments, approval delegations, PDF enclosures, event dossiers, and notification webhooks.

-- 1. Open signup: allow anyone to create an account (email or OAuth) without pre-seeding expected_accounts.
create or replace function private.on_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from private.expected_accounts where email = lower(new.email);
  perform pg_advisory_xact_lock(hashtext('latterly.access'));
  insert into public.profiles (id, email, full_name, role)
  values (
    new.id,
    lower(coalesce(new.email, '')),
    left(trim(coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name', '')), 120),
    case when exists (select 1 from public.profiles) then 'student' else 'super_admin' end::public.app_role
  );
  return new;
end $$;

-- 2. Notification webhook URL on institution settings.
alter table public.institution add column if not exists webhook_url text not null default '';

-- 3. Threaded document comments.
create table if not exists public.document_comments (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references public.documents on delete cascade,
  author_id uuid not null references public.profiles on delete cascade,
  author_name text not null default '',
  body text not null check (length(trim(body)) between 1 and 2000),
  created_at timestamptz not null default now()
);
create index if not exists document_comments_doc_idx on public.document_comments (document_id, created_at);
alter table public.document_comments enable row level security;

create policy comments_read on public.document_comments for select to authenticated
  using (private.can_view_document(document_id));
create policy comments_insert on public.document_comments for insert to authenticated
  with check (author_id = auth.uid() and private.can_view_document(document_id));
create policy comments_delete on public.document_comments for delete to authenticated
  using (author_id = auth.uid() or private.is_admin());

-- 4. Approval delegations (temporary hand-off while on leave).
create table if not exists public.approval_delegations (
  id uuid primary key default gen_random_uuid(),
  from_profile_id uuid not null references public.profiles on delete cascade,
  to_profile_id uuid not null references public.profiles on delete cascade,
  ends_at timestamptz,
  created_at timestamptz not null default now(),
  check (from_profile_id <> to_profile_id),
  unique (from_profile_id)
);
alter table public.approval_delegations enable row level security;

create policy delegations_read on public.approval_delegations for select to authenticated
  using (from_profile_id = auth.uid() or to_profile_id = auth.uid() or private.is_office());
create policy delegations_write on public.approval_delegations for all to authenticated
  using (from_profile_id = auth.uid() or private.is_admin())
  with check (from_profile_id = auth.uid() or private.is_admin());

-- 5. PDF enclosures attached to a document.
create table if not exists public.document_enclosures (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references public.documents on delete cascade,
  name text not null check (length(trim(name)) between 1 and 160),
  path text not null unique,
  size_bytes int not null default 0,
  created_by uuid references public.profiles on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists document_enclosures_doc_idx on public.document_enclosures (document_id, created_at);
alter table public.document_enclosures enable row level security;

create policy enclosures_read on public.document_enclosures for select to authenticated
  using (private.can_view_document(document_id));
create policy enclosures_write on public.document_enclosures for all to authenticated
  using (exists (select 1 from public.documents d where d.id = document_id and d.owner_id = auth.uid() and d.status in ('draft', 'rejected')))
  with check (exists (select 1 from public.documents d where d.id = document_id and d.owner_id = auth.uid() and d.status in ('draft', 'rejected')));

-- 6. Event dossiers (group related proposals, permissions, reports, and certificates).
create table if not exists public.events (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) between 1 and 160),
  event_date date,
  created_by uuid references public.profiles on delete set null,
  created_at timestamptz not null default now()
);
alter table public.events enable row level security;
create policy events_read on public.events for select to authenticated using (true);
create policy events_write on public.events for all to authenticated
  using (created_by = auth.uid() or private.is_office())
  with check (created_by = auth.uid() or private.is_office());

alter table public.documents add column if not exists event_id uuid references public.events on delete set null;
create index if not exists documents_event_idx on public.documents (event_id);
