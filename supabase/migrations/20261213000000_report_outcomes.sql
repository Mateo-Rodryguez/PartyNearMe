-- Telling people what happened to their reports. When a moderator acts on
-- something, its open reports close (actioned or dismissed); resolved_at
-- records when, so each reporter gets one notification saying we reviewed it.
alter table public.reports add column resolved_at timestamptz;

-- Reports closed before this change stay quiet: no notification for old news.

-- The signed-in user's own closed reports, for GET /notifications. Reports
-- have no select policy (only moderators read them, through the API's
-- connection), so this reads just the reporter's own, and only the outcome:
-- never what was reported or what the moderator wrote.
create function public.my_reviewed_reports()
returns table (id uuid, status text, resolved_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select r.id, r.status, r.resolved_at
  from public.reports r
  where r.reporter_id = (select auth.uid()) and r.status in ('actioned', 'dismissed') and r.resolved_at is not null
$$;
revoke execute on function public.my_reviewed_reports() from public, anon;
grant execute on function public.my_reviewed_reports() to authenticated;
