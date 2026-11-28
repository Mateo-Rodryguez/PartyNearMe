-- Who actually came to a party, for the host's insights (RSVPs against real
-- show-ups, and when people arrived). A guest is checked in either by the
-- host ticking them off the guest list at the door, or by the guest tapping
-- "I'm here" near the venue while the party is on. One row per guest; the
-- first check-in's time is kept as their arrival time.

create table public.check_ins (
  event_id   uuid not null references public.events (id) on delete cascade,
  user_id    uuid not null references public.profiles (id) on delete cascade,
  -- host: ticked off by the host; self: the guest's own "I'm here".
  method     text not null check (method in ('host', 'self')),
  created_at timestamptz not null default now(),
  primary key (event_id, user_id)
);
create index check_ins_user_idx on public.check_ins (user_id);

-- The API writes check-ins as the owner after its own checks (going guest,
-- near the venue, during the party). People can read their own check-ins and
-- hosts can read their party's; nobody writes through the Data API.
alter table public.check_ins enable row level security;
create policy check_ins_select on public.check_ins for select to authenticated
  using (
    user_id = (select auth.uid())
    or exists (select 1 from public.events e where e.id = event_id and e.organiser_id = (select auth.uid()))
  );
grant select on public.check_ins to authenticated;
grant all on public.check_ins to service_role;
