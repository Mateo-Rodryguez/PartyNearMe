-- Blocking someone cuts every tie that could let them keep track of you.
--
-- Before: a block hid people from lists and chats, but a blocked person kept
-- following you, could follow you again, and could still RSVP to your
-- parties and see your RSVPs as "friends going". Following needs no
-- approval, so that let someone you blocked watch where you'd be.
--
-- Now, the moment either person blocks the other:
-- - follows between the two are removed, both ways, and can't be re-made;
-- - the blocked person's RSVPs to the blocker's upcoming parties are removed
--   (which also takes them out of those party chats), and they can't RSVP
--   to the blocker's parties again;
-- - the blocker's own RSVPs to the blocked person's parties stay (they
--   decide whether to go), but neither can RSVP to the other's parties anew.
-- The API also hides the blocker's parties and RSVPs from the blocked person
-- (backend/src/modules/events).

create function public.is_blocked_between(a uuid, b uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.blocks
    where (blocker_id = a and blocked_id = b) or (blocker_id = b and blocked_id = a)
  );
$$;
revoke execute on function public.is_blocked_between(uuid, uuid) from public, anon;
grant execute on function public.is_blocked_between(uuid, uuid) to authenticated, service_role;

-- Whether blocker has blocked blocked. RLS only shows people their own blocks,
-- so queries running as the user need this to respect blocks made by others.
create function public.has_blocked(blocker uuid, blocked uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.blocks where blocker_id = blocker and blocked_id = blocked);
$$;
revoke execute on function public.has_blocked(uuid, uuid) from public, anon;
grant execute on function public.has_blocked(uuid, uuid) to authenticated, service_role;

create function public.block_cuts_ties() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.follows
  where (follower_id = new.blocker_id and followee_id = new.blocked_id)
     or (follower_id = new.blocked_id and followee_id = new.blocker_id);
  delete from public.rsvps r
  using public.events e
  where e.id = r.event_id and e.organiser_id = new.blocker_id and r.user_id = new.blocked_id
    and coalesce(e.ends_at, e.starts_at + interval '12 hours') > now();
  return null;
end;
$$;
revoke execute on function public.block_cuts_ties() from public, anon, authenticated;

create trigger blocks_cut_ties
  after insert on public.blocks
  for each row execute function public.block_cuts_ties();

-- No following someone you blocked, or who blocked you.
drop policy follows_insert on public.follows;
create policy follows_insert on public.follows for insert to authenticated
  with check (follower_id = (select auth.uid()) and not public.is_blocked_between(follower_id, followee_id));

-- No RSVPing to the parties of a host who blocked you (or whom you blocked).
create function public.rsvp_allowed(event uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.events e
    where e.id = event and e.status = 'published'
      and not public.is_blocked_between(e.organiser_id, (select auth.uid()))
  );
$$;
revoke execute on function public.rsvp_allowed(uuid) from public, anon;
grant execute on function public.rsvp_allowed(uuid) to authenticated, service_role;

drop policy rsvps_insert on public.rsvps;
create policy rsvps_insert on public.rsvps for insert to authenticated
  with check (user_id = (select auth.uid()) and public.rsvp_allowed(event_id));
drop policy rsvps_update on public.rsvps;
create policy rsvps_update on public.rsvps for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()) and public.rsvp_allowed(event_id));

-- Blocks made before this migration: cut the same ties now.
delete from public.follows f
using public.blocks b
where (f.follower_id = b.blocker_id and f.followee_id = b.blocked_id)
   or (f.follower_id = b.blocked_id and f.followee_id = b.blocker_id);
delete from public.rsvps r
using public.events e, public.blocks b
where e.id = r.event_id and e.organiser_id = b.blocker_id and r.user_id = b.blocked_id
  and coalesce(e.ends_at, e.starts_at + interval '12 hours') > now();
