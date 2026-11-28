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

Design doc: "Meetbry share links: privacy and safety design" (Claude Docs).
Decided by Mateo (2026-11-28): people without an account only see parties
through a share link (no browsing), and RSVPing needs Google or an email code.

- **Link:** `https://meetbry.com/i/<token>`. The token is `events.share_token`,
  32 random hex characters, set only by the API. The host can make a new one
  (`POST /events/:id/share-link`) or turn it off (`DELETE`); old links and
  their QR codes stop working at once. A private party's token is only given
  to its host.
- **What a visitor sees** (`GET /public/invites/:token`, rate limited to 30 a
  minute per IP): title, time, cover, the host's name and picture, the area
  rounded to about a kilometre, how many are going. Never who is going, the
  venue or exact spot, the host's profile or other parties. A private party's
  description is left out, since hosts sometimes write the address there.
- **Link previews** (WhatsApp, iMessage): `web/functions/i/[token].js` (a free
  Cloudflare Pages Function) gives preview bots the API's plain page
  `GET /i/:token`, which shows the same flyer.
- **Signed in:** `GET /invites/:token` returns the party's id, except to people
  the host has blocked.
- **Old id links** (`/e/<id>`) can't be turned off, so for a private party they
  show nothing but "A private party".
