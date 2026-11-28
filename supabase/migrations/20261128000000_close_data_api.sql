-- Switch off Supabase's Data API (PostgREST, /rest/v1 and /graphql/v1).
--
-- Nothing uses it: the apps and the website talk to our own API, and live chat
-- goes through Realtime, which doesn't pass through PostgREST. But the
-- publishable key ships inside the website, and the Data API runs queries as
-- the signed-in user with the same table grants our API uses. So anyone with a
-- free account could skip the API's privacy rules and read, for example, the
-- exact location of private parties or every RSVP. Our API hides those; the
-- Data API doesn't.
--
-- PostgREST runs this function before every request (its "pre-request" hook),
-- so it refuses them all. Our API connects to Postgres directly and never runs
-- it. A second lock lives in the dashboard (Project Settings > Data API:
-- switch the Data API off); see docs/security.md.

create function public.refuse_data_api() returns void
language plpgsql stable set search_path = '' as $$
begin
  raise exception 'The Data API is switched off. Use the Meetbry API.'
    using errcode = '42501';
end;
$$;
revoke execute on function public.refuse_data_api() from public;
grant execute on function public.refuse_data_api() to anon, authenticated, service_role;

-- Only Supabase has the authenticator role (the one PostgREST logs in as).
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'authenticator') then
    alter role authenticator set pgrst.db_pre_request = 'public.refuse_data_api';
    notify pgrst, 'reload config';
  end if;
end;
$$;
