-- Visits: how many times a day the website and the two apps are opened, kept
-- for good, so there is an all-time count per platform (docs/analytics.md).
--
-- PostHog's usage stats can't give that: they only start once someone has
-- signed in and set up an account, they stop for anyone who turned "Share
-- usage stats" off, and the free plan doesn't keep events forever. This table
-- is the plain count underneath: one row per day, platform and signed-in or
-- not, holding a number. No account id, device id, IP address, location or
-- page is stored, so nobody can be told apart, and nothing here is personal.
--
-- A visit is opening the app or the website, or coming back to it after 30+
-- minutes away (the same gap that starts a new PostHog session).

create table public.visits (
  day       date not null default current_date,
  platform  text not null check (platform in ('web', 'android', 'ios')),
  signed_in boolean not null,
  visits    integer not null default 1 check (visits >= 0),
  primary key (day, platform, signed_in)
);

-- Written and read only by our API (which connects as the owner); never through the Data API.
alter table public.visits enable row level security;
revoke all on public.visits from anon, authenticated;
grant all on public.visits to service_role;
