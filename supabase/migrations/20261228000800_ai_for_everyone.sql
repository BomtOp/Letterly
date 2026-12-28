-- AI help now runs on a free plan, so members get it too, with a smaller share of the day.
create or replace function public.take_ai_turn(p_daily_limit int) returns boolean
language plpgsql security definer set search_path = '' as $$
declare n int; who public.app_role := private.my_role();
begin
  if who is null then return false; end if;
  insert into private.ai_usage (profile_id, used) values (auth.uid(), 1)
    on conflict (profile_id, day) do update set used = private.ai_usage.used + 1 returning used into n;
  return n <= least(p_daily_limit, case when who = 'member' then 20 else 500 end);
end $$;
