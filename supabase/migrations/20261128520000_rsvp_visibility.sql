-- Who sees the parties you're going to ("Ana is going" on a party).
--
-- Following needs no approval, so showing your RSVPs to everyone who follows
-- you would let a stranger follow you and track where you'll be. Mateo chose
-- (2026-11-28): a setting, mutual follows by default.
--   mutual    : people you follow who also follow you (the default)
--   followers : everyone who follows you
--   nobody    : no one (the host still sees their guest list)

alter table public.user_settings
  add column rsvps_visible_to text not null default 'mutual'
    check (rsvps_visible_to in ('mutual', 'followers', 'nobody'));

-- Whether viewer may see that goer is going to a party. Reads both people's
-- settings and follows, which RLS hides from the viewer, so it runs as owner.
create function public.rsvp_visible_to(goer uuid, viewer uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select goer = viewer or (
    exists (select 1 from public.follows where follower_id = viewer and followee_id = goer)
    and not public.is_blocked_between(goer, viewer)
    and case coalesce((select rsvps_visible_to from public.user_settings where user_id = goer), 'mutual')
          when 'followers' then true
          when 'mutual' then exists (select 1 from public.follows where follower_id = goer and followee_id = viewer)
          else false
        end
  );
$$;
revoke execute on function public.rsvp_visible_to(uuid, uuid) from public, anon;
grant execute on function public.rsvp_visible_to(uuid, uuid) to authenticated, service_role;
