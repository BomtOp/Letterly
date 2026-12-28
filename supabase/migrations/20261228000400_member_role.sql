-- Someone from outside the college who signed up with Google. On its own, because a new role can't be used in the migration that adds it.
alter type public.app_role add value if not exists 'member';
