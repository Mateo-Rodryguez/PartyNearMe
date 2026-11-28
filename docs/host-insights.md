# Party insights for hosts

How a host's party did, on the party page under **Insights** (host only), in
the Android and iPhone apps and on the web. Built from data Meetbry already
keeps, plus check-ins. Counts only: insights never say who did what, beyond
the guest list the host already sees.

## What hosts see

**Summary** (every host, always free)

- Seen by: people who saw the party in a list (For you, Nearby, the feed...).
- Opened by: people who opened its page.
- Going, interested, waiting for approval; saves, shares from the apps, opens
  of its share link (link-preview bots aren't counted), chat invites sent.
- Checked in, and the **show-up rate** (checked in / going) once it has started.

**Deeper sections** (`pro`: free for every host for now, see Tiers)

- **When people said yes**: going RSVPs by how long before the start (3+
  weeks, 1-3 weeks, 2-7 days, 1-2 days, last day).
- **Arrivals**: check-ins per half hour and the busiest half hour.
- **How guests found it**: for each guest going, a chat invite sent to them
  before they said yes, else the first list they saw or opened it from
  (For you, Nearby, feed, host's profile, search, saved), else "a shared link
  or elsewhere".
- **Came back**: guests going who also went to one of the host's earlier parties.
- **Compared with your last parties**: the host's last five published parties
  before this one (going, checked in, opened by) and their averages.

## Check-ins

Show-ups and arrival times need to know who actually came, so there are two
ways to check in (table `check_ins`, one row per guest, the first time kept):

- **The host ticks guests off** on the guest list, which now opens for public
  parties too. Opens two hours before the start, so arrival times mean something.
  `PUT` / `DELETE /events/:id/guests/:userId/check-in`.
- **The guest taps "I'm here"** on the party page: only someone going, from
  30 minutes before the start to the end (or 8 hours after the start), and
  within 400 m of the venue. `PUT /events/:id/check-in` with `{lat, lng}`;
  returns the party with `checked_in_by_me`.

`GET /events/:id/guests` returns `checked_in` for each guest going.

## API

`GET /events/:id/insights` (host only, 404 for anyone else):

```json
{
  "tier": "free",
  "pro_included": true,
  "started": true,
  "summary": { "seen_by": 120, "opened_by": 64, "saves": 9, "shares": 5, "link_opens": 31,
               "invites_sent": 12, "going": 40, "interested": 15, "requested": 0,
               "checked_in": 31, "show_up_rate": 0.775 },
  "pro": {
    "rsvp_timing": [{ "bucket": "over_3_weeks", "going": 2 }, "... one per bucket, in order"],
    "arrivals": [{ "at": "2026-11-28T21:00:00.000Z", "count": 6 }, "... every half hour, gaps filled"],
    "peak_arrival": "2026-11-28T22:30:00.000Z",
    "sources": [{ "source": "invite", "guests": 14 }, "... biggest first: for_you, nearby, feed, profile, search, saved, other"],
    "repeat_guests": 11,
    "previous": { "events": [{ "id": "...", "title": "...", "starts_at": "...", "going": 30, "checked_in": 22, "opened_by": 50 }],
                  "avg_going": 30, "avg_checked_in": 22, "avg_opened_by": 50 }
  }
}
```

`pro` is null when the host's tier doesn't include it. Clients show the summary
always and the deeper sections only when `pro` is present, so gating them is a
server change only.

## Tiers

The agreed money plan (project notes, 2026-11-28): grow by word of mouth,
keep guests and small hosts completely free, and later charge only hosts of
big parties for extras like these deeper insights. Nothing is charged yet.

- `src/modules/insights/tier.ts`: `hostTier()` returns `"free"` for everyone;
  `includesPro()` decides whether `pro` is filled in.
- `HOST_INSIGHTS_PRO_FOR_EVERYONE` (Render env, default `true`): every host gets
  the deeper sections. Setting it to `false` keeps them for `"pro"` hosts only,
  which needs a real tier (a paid plan) first.
