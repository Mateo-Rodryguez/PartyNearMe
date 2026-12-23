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
  host's profile or other parties.
- **Public parties show where they are** (decided by Mateo, 2026-12-23): the
  flyer's `place` has the venue name and exact spot, so a guest can get
  directions (Apple Maps, Google Maps, Waze) without signing in. Anyone signed
  in could already see a public party's spot on Nearby.
- **Private parties never do**: `place` is null, and the description is left
  out too, since hosts sometimes write the address there. Guests sign in to ask
  to join, and only those the host approves see where it is.
- **Link previews** (WhatsApp, iMessage): `web/functions/i/[token].js` (a free
  Cloudflare Pages Function) gives preview bots the API's plain page
  `GET /i/:token`, which shows the same flyer.
- **Signed in:** `GET /invites/:token` returns the party's id, except to people
  the host has blocked.
- **Old id links** (`/e/<id>`) can't be turned off, so for a private party they
  show nothing but "A private party".

## Post locations are only the area

The apps add where you are to a new post (on by default) so the feed can
favour nearby photos. The trigger `posts_round_location`
(`20261128530000_round_post_locations.sql`) rounds it to two decimals, about a
kilometre, before it's stored, so nobody can tell where someone lives from
what they post. The apps never show a post's coordinates; the feed only needs
the area.

## Sign in with an email code (website)

People who open a share link can sign in with Google, or with a 6-digit code
sent to their email: no password and nothing to install. It makes a normal
account, so hosts can block them and reports work as in the apps. The option
stays hidden until `emailCodes` is `true` in `web/src/lib/config.ts`, because
Supabase's built-in email sender only reaches the project's own team.

One-time setup (Mateo, all free):

1. **An email sender.** For example Resend (free: 3,000 emails a month,
   100 a day): sign up, add the domain `meetbry.com`, and add the DNS
   records it shows in Cloudflare (DNS > Records). Create an SMTP password.
2. **Supabase > Authentication > Emails > SMTP settings:** turn on custom
   SMTP with Resend's host `smtp.resend.com`, port `465`, user `resend`, the
   password from step 1, sender `Meetbry <hello@meetbry.com>`.
3. **Supabase > Authentication > Emails > Templates > Magic Link:** add the
   code, for example `<p>Your Meetbry code is <strong>{{ .Token }}</strong></p>`.
4. Tell Claude, which flips `emailCodes` to `true`.

Supabase limits how many emails and sign-in attempts each address and IP can
make (Authentication > Rate Limits), which is what slows down bots here.
Cloudflare Turnstile would add a check, but Supabase applies it to every
sign-in, including the phone apps, so it waits until the apps support it too.
