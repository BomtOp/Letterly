-- Each person can keep their own signature, for the letters they write. The server sets it, and only for whoever is signed in.

alter table public.profiles add column signature_asset_id uuid references public.assets on delete set null;
