-- Thanking the people who help shape Meetbry early on.
--
-- founding_member_at: when a moderator gave the person the "Founding member"
-- badge, shown next to their name on their profile. Null for everyone else.
-- Only the API (as the owner) sets it; people can't give it to themselves,
-- because authenticated only has column-level update grants on profiles.
alter table public.profiles add column founding_member_at timestamptz;

-- What happened to each message sent from Send feedback, which the sender can
-- follow in the app: received (read, nothing decided yet), planned (we're going
-- to do it), shipped (it's in the app now). helpful_at marks the messages that
-- helped most. note is an optional short reply from us that the sender sees.
-- Feedback stays unreadable through the Data API: the API reads people's own
-- rows back for them as the owner.
alter table public.feedback
  add column status text not null default 'received' check (status in ('received', 'planned', 'shipped')),
  add column status_changed_at timestamptz,
  add column helpful_at timestamptz,
  add column note text check (char_length(note) between 1 and 300);

-- The moderators' list of messages to read, newest first.
create index feedback_written_idx on public.feedback (created_at desc) where kind in ('love', 'problem', 'idea');
-- The "You asked, we built it" notifications.
create index feedback_shipped_idx on public.feedback (user_id, status_changed_at desc) where status = 'shipped';

-- The signed-in person's own shipped ideas, for their notifications, which are
-- worked out as that person (see the notifications migration). Security
-- definer because feedback has no select grant at all; it only ever returns
-- the caller's own rows, and only what a notification needs.
create function public.my_shipped_feedback()
returns table (id uuid, body text, shipped_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select f.id, f.body, f.status_changed_at
  from public.feedback f
  where f.user_id = (select auth.uid()) and f.status = 'shipped' and f.status_changed_at is not null
$$;
revoke execute on function public.my_shipped_feedback() from public, anon;
grant execute on function public.my_shipped_feedback() to authenticated;

-- Giving or taking away the badge is logged with the other moderator actions.
alter table public.moderation_actions drop constraint moderation_actions_action_check;
alter table public.moderation_actions add constraint moderation_actions_action_check
  check (action in ('remove', 'restore', 'dismiss', 'remove_picture', 'delete_account', 'give_founding', 'remove_founding'));
