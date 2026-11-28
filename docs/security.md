# Security and privacy notes

## Supabase's Data API is off

The apps and the website only talk to our own API (`backend/`) and, for live
chat, to Supabase Realtime. Nothing uses Supabase's Data API (`/rest/v1`,
`/graphql/v1`). It is switched off because it would run queries as the
signed-in user with the same table grants our API uses, skipping the API's
privacy rules (for example, the rough area shown for private parties).

Two locks:

1. **Migration `20261128000000_close_data_api.sql`** sets PostgREST's
   pre-request hook to `public.refuse_data_api()`, which refuses every request.
2. **Dashboard (Mateo, once):** Supabase dashboard > Project Settings >
   Data API > switch "Enable Data API" off (or remove `public` from
   "Exposed schemas").

If something ever needs the Data API, it has to come with its own review of
every table grant and RLS policy first; prefer adding a route to our API.

Check it's closed (any signed-in token, or the publishable key alone):

```sh
curl -s "https://vvkckzrhzgdrazhjitse.supabase.co/rest/v1/events?select=id" \
  -H "apikey: <publishable key>"
# Expect an error, never rows.
```

## Share links and visitors without an account

See the design doc "Meetbry share links: privacy and safety design". In short:
people without an account see only what a flyer would show (title, time,
cover, host's name, rough area, how many are going), never who is going or the
exact address.
