-- A post's location is the area it was posted from, never the exact spot.
--
-- The apps add where you are to a new post (on by default, so the feed can
-- favour nearby photos), and every viewer's API response carried it to six
-- decimals: someone posting from home told every follower where they live.
-- Two decimals is about a kilometre, the same as a share link's flyer, which
-- is all the feed's "nearby" ranking needs (it fades over 5 km).
-- docs/security.md.

create function public.round_post_location() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.location is not null then
    new.location := extensions.st_setsrid(extensions.st_makepoint(
      round(extensions.st_x(new.location::extensions.geometry)::numeric, 2)::float8,
      round(extensions.st_y(new.location::extensions.geometry)::numeric, 2)::float8
    ), 4326)::extensions.geography;
  end if;
  return new;
end $$;

create trigger posts_round_location
  before insert or update of location on public.posts
  for each row execute function public.round_post_location();

-- Posts made before this: the trigger rounds them as they're rewritten.
update public.posts set location = location where location is not null;
