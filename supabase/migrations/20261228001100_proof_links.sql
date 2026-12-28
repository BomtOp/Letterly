-- A link that shows one letter to someone without an account. Its writer makes it, and can turn it off.
create table public.proof_links (
  document_id uuid primary key references public.documents(id) on delete cascade,
  key text not null unique default replace(gen_random_uuid()::text, '-', ''),
  expires_at timestamptz not null default now() + interval '7 days'
);
alter table public.proof_links enable row level security;
revoke all on public.proof_links from anon, authenticated;
grant select, delete on public.proof_links to authenticated;
grant insert (document_id) on public.proof_links to authenticated;
grant all on public.proof_links to service_role;
create policy "writer" on public.proof_links for all to authenticated
  using ((select private.my_role()) is not null and exists (select 1 from public.documents d where d.id = document_id and d.owner_id = (select auth.uid())))
  with check ((select private.my_role()) is not null and exists (select 1 from public.documents d where d.id = document_id and d.owner_id = (select auth.uid())));
