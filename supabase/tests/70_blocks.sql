-- Blocking cuts follows and RSVPs, and stops them coming back. Rolled back at the end.
begin;

create schema tests;
create function tests.expect_error(stmt text, label text) returns void language plpgsql as $$
begin
  begin
    execute stmt;
  exception when others then
    return;
  end;
  raise exception 'expected an error but none was raised: %', label;
end;
$$;
grant usage on schema tests to authenticated;
grant execute on all functions in schema tests to authenticated;

-- a: the host; b: someone a blocks.
insert into auth.users (id) values
  ('00000000-0000-0000-0000-00000000000a'),
  ('00000000-0000-0000-0000-00000000000b');
insert into public.events (id, organiser_id, title, starts_at, location, status) values
  ('20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000a', 'Upcoming',
   now() + interval '1 day', extensions.st_point(0, 0, 4326)::extensions.geography, 'published');
insert into public.follows (follower_id, followee_id) values
  ('00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000b'),
  ('00000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-00000000000a');
insert into public.rsvps (event_id, user_id, status) values
  ('20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000b', 'going');

insert into public.blocks (blocker_id, blocked_id)
values ('00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000b');

do $$
begin
  if exists (select 1 from public.follows) then raise exception 'a block should remove follows both ways'; end if;
  if exists (select 1 from public.rsvps) then raise exception 'a block should remove their RSVP to the host''s party'; end if;
end;
$$;

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000b', true);
select tests.expect_error(
  $$insert into public.follows (follower_id, followee_id)
    values ('00000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-00000000000a')$$,
  'cannot follow someone who blocked you');
select tests.expect_error(
  $$insert into public.rsvps (event_id, user_id, status)
    values ('20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000b', 'going')$$,
  'cannot RSVP to the party of a host who blocked you');

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', true);
select tests.expect_error(
  $$insert into public.follows (follower_id, followee_id)
    values ('00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000b')$$,
  'cannot follow someone you blocked');

rollback;
