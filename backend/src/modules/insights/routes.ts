import { z } from "zod";
import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import type { Db } from "../../db.js";
import { HttpError } from "../../errors.js";
import { hostTier, includesPro } from "./tier.js";

/**
 * How a host's party did: who saw it, who came, when they arrived and how
 * they found it. Counts only, never who did what, beyond the guest list the
 * host already has. See docs/host-insights.md.
 */

const int = z.number().int();

/** When "going" RSVPs came in, by how long before the start. */
export const RSVP_TIMING = ["over_3_weeks", "1_3_weeks", "2_7_days", "1_2_days", "last_day"] as const;

/**
 * Where guests first came across the party in the app: an invite in chat, a
 * list (For you, Nearby, the feed, the host's profile, search, saved), or
 * "other" (a shared link or somewhere not logged).
 */
export const SOURCES = ["invite", "for_you", "nearby", "feed", "profile", "search", "saved", "other"] as const;

const previousEvent = z.object({
  id: z.guid(),
  title: z.string(),
  starts_at: z.date(),
  going: int,
  checked_in: int,
  opened_by: int,
});

export const insights = z.object({
  /** The host's tier. Everyone is "free" for now. */
  tier: z.enum(["free", "pro"]),
  /** Whether `pro` is filled in. True for every host while Meetbry is new. */
  pro_included: z.boolean(),
  /** The party has started, so the show-up numbers mean something. */
  started: z.boolean(),
  summary: z.object({
    /** People who saw it in a list (For you, Nearby, the feed...). */
    seen_by: int,
    /** People who opened its page. */
    opened_by: int,
    saves: int,
    /** Times it was shared from the apps. */
    shares: int,
    /** Opens of its share link by people (link-preview bots aren't counted). */
    link_opens: int,
    /** Chat invites sent for it. */
    invites_sent: int,
    going: int,
    interested: int,
    requested: int,
    checked_in: int,
    /** checked_in / going, 0 to 1; null before the party starts or with nobody going. */
    show_up_rate: z.number().nullable(),
  }),
  pro: z
    .object({
      rsvp_timing: z.array(z.object({ bucket: z.enum(RSVP_TIMING), going: int })),
      /** Check-ins per half hour, from the first to the last. */
      arrivals: z.array(z.object({ at: z.date(), count: int })),
      /** Start of the busiest half hour; null with no check-ins. */
      peak_arrival: z.date().nullable(),
      /** Guests going, by where they first found the party; biggest first, empty sources left out. */
      sources: z.array(z.object({ source: z.enum(SOURCES), guests: int })),
      /** Guests going who also went to one of the host's earlier parties. */
      repeat_guests: int,
      /** The host's last few parties before this one, newest first, and their averages. */
      previous: z.object({
        events: z.array(previousEvent),
        avg_going: z.number().nullable(),
        avg_checked_in: z.number().nullable(),
        avg_opened_by: z.number().nullable(),
      }),
    })
    .nullable(),
});
export type Insights = z.infer<typeof insights>;

/** How many earlier parties the comparison looks at. */
const PREVIOUS_EVENTS = 5;
/** Interactions reach the API in batches, so they can land a little after the RSVP they led to. */
const BATCH_SLACK = "10 minutes";

const SURFACE_SOURCE: Record<string, (typeof SOURCES)[number]> = {
  for_you_parties: "for_you",
  nearby: "nearby",
  feed: "feed",
  profile: "profile",
  search: "search",
  saved: "saved",
};

export const insightsRoutes: FastifyPluginAsyncZod<{ db: Db; proForEveryone: boolean }> = async (
  app,
  { db, proForEveryone },
) => {
  app.get("/events/:id/insights", {
    schema: { params: z.object({ id: z.guid() }), response: { 200: insights } },
  }, async (request): Promise<Insights> => {
    const me = request.userId;
    const id = request.params.id;
    // Runs as the owner (the interaction log is service-only), so check the host first.
    const [ev] = await db`
      select id, organiser_id, starts_at from public.events
      where id = ${id} and organiser_id = ${me} and status <> 'removed'
    `;
    if (!ev) throw new HttpError(404, "Event not found");
    const startsAt = ev.starts_at as Date;
    const started = startsAt.getTime() <= Date.now();
    const tier = hostTier(me);
    const pro = includesPro(tier, proForEveryone);

    const [s] = await db`
      select
        (select count(distinct i.user_id)::int from public.interactions i
         where i.event_id = ${id} and i.kind = 'impression' and i.user_id <> ${me}) as seen_by,
        (select count(distinct i.user_id)::int from public.interactions i
         where i.event_id = ${id} and i.kind = 'open' and i.user_id <> ${me}) as opened_by,
        (select count(*)::int from public.saved_events sv where sv.event_id = ${id}) as saves,
        (select count(*)::int from public.interactions i
         where i.event_id = ${id} and i.kind = 'share') as shares,
        (select coalesce(sum(v.views), 0)::int from public.share_link_views v
         where v.kind = 'party' and v.target_id = ${id}) as link_opens,
        (select count(*)::int from public.messages m where m.event_id = ${id}) as invites_sent,
        (select count(*)::int from public.rsvps r where r.event_id = ${id} and r.status = 'going' and r.user_id <> ${me}) as going,
        (select count(*)::int from public.rsvps r where r.event_id = ${id} and r.status = 'interested') as interested,
        (select count(*)::int from public.rsvps r where r.event_id = ${id} and r.status = 'requested') as requested,
        (select count(*)::int from public.check_ins c where c.event_id = ${id}) as checked_in
    `;
    if (!s) throw new Error("summary returned no row");
    const going = s.going as number;
    const checkedIn = s.checked_in as number;
    const summary = {
      seen_by: s.seen_by as number,
      opened_by: s.opened_by as number,
      saves: s.saves as number,
      shares: s.shares as number,
      link_opens: s.link_opens as number,
      invites_sent: s.invites_sent as number,
      going,
      interested: s.interested as number,
      requested: s.requested as number,
      checked_in: checkedIn,
      show_up_rate: started && going > 0 ? Math.min(1, checkedIn / going) : null,
    };

    if (!pro) return { tier, pro_included: false, started, summary, pro: null };

    // Guests going (not the host), with when they said so.
    const guests = db`
      guests as (
        select r.user_id, r.created_at from public.rsvps r
        where r.event_id = ${id} and r.status = 'going' and r.user_id <> ${me}
      )
    `;

    const [timing, arrivals, sources, repeat, previous] = await Promise.all([
      db`
        with ${guests}
        select case
                 when ${startsAt}::timestamptz - created_at > interval '21 days' then 'over_3_weeks'
                 when ${startsAt}::timestamptz - created_at > interval '7 days' then '1_3_weeks'
                 when ${startsAt}::timestamptz - created_at > interval '2 days' then '2_7_days'
                 when ${startsAt}::timestamptz - created_at > interval '1 day' then '1_2_days'
                 else 'last_day'
               end as bucket,
               count(*)::int as going
        from guests group by 1
      `,
      db`
        select to_timestamp(floor(extract(epoch from created_at) / 1800) * 1800) as at, count(*)::int as count
        from public.check_ins where event_id = ${id}
        group by 1 order by 1
      `,
      // An invite in a chat they're in, sent before they said yes, counts first;
      // otherwise the list they first saw or opened it from.
      db`
        with ${guests}
        select case
                 when exists (
                   select 1 from public.messages m
                   join public.conversation_members cm on cm.conversation_id = m.conversation_id and cm.user_id = g.user_id
                   where m.event_id = ${id} and m.sender_id <> g.user_id and m.created_at <= g.created_at
                 ) then 'invite'
                 else (
                   select i.surface from public.interactions i
                   where i.event_id = ${id} and i.user_id = g.user_id and i.kind in ('impression', 'open')
                     and i.surface is not null and i.created_at <= g.created_at + ${BATCH_SLACK}::interval
                   order by i.created_at limit 1
                 )
               end as source,
               count(*)::int as guests
        from guests g group by 1
      `,
      db`
        with ${guests}
        select count(*)::int as repeat_guests from guests g
        where exists (
          select 1 from public.rsvps r join public.events e on e.id = r.event_id
          where r.user_id = g.user_id and r.status = 'going' and e.organiser_id = ${me}
            and e.id <> ${id} and e.status = 'published' and e.starts_at < ${startsAt}::timestamptz
        )
      `,
      db`
        select e.id, e.title, e.starts_at,
          (select count(*)::int from public.rsvps r where r.event_id = e.id and r.status = 'going' and r.user_id <> ${me}) as going,
          (select count(*)::int from public.check_ins c where c.event_id = e.id) as checked_in,
          (select count(distinct i.user_id)::int from public.interactions i
           where i.event_id = e.id and i.kind = 'open' and i.user_id <> ${me}) as opened_by
        from public.events e
        where e.organiser_id = ${me} and e.id <> ${id} and e.status = 'published' and e.starts_at < ${startsAt}::timestamptz
        order by e.starts_at desc
        limit ${PREVIOUS_EVENTS}
      `,
    ]);

    const byBucket = new Map(timing.map((t) => [t.bucket as string, t.going as number]));
    const bySource = new Map<(typeof SOURCES)[number], number>();
    for (const row of sources) {
      const source = SURFACE_SOURCE[row.source as string] ?? (row.source === "invite" ? "invite" : "other");
      bySource.set(source, (bySource.get(source) ?? 0) + (row.guests as number));
    }
    const arrivalRows = arrivals.map((a) => ({ at: a.at as Date, count: a.count as number }));
    const peak = arrivalRows.reduce<{ at: Date; count: number } | null>((best, a) => (!best || a.count > best.count ? a : best), null);
    const prev = previous.map((p) => ({
      id: p.id as string,
      title: p.title as string,
      starts_at: p.starts_at as Date,
      going: p.going as number,
      checked_in: p.checked_in as number,
      opened_by: p.opened_by as number,
    }));
    const avg = (pick: (p: (typeof prev)[number]) => number) =>
      prev.length === 0 ? null : Math.round((prev.reduce((sum, p) => sum + pick(p), 0) / prev.length) * 10) / 10;

    return {
      tier,
      pro_included: true,
      started,
      summary,
      pro: {
        rsvp_timing: RSVP_TIMING.map((bucket) => ({ bucket, going: byBucket.get(bucket) ?? 0 })),
        arrivals: fillHalfHours(arrivalRows),
        peak_arrival: peak?.at ?? null,
        sources: [...bySource].map(([source, n]) => ({ source, guests: n })).sort((a, b) => b.guests - a.guests),
        repeat_guests: (repeat[0]?.repeat_guests as number | undefined) ?? 0,
        previous: {
          events: prev,
          avg_going: avg((p) => p.going),
          avg_checked_in: avg((p) => p.checked_in),
          avg_opened_by: avg((p) => p.opened_by),
        },
      },
    };
  });
};

/** Adds the empty half hours between the first and last arrival, so a chart has no gaps. Capped at a day. */
export function fillHalfHours(rows: { at: Date; count: number }[]): { at: Date; count: number }[] {
  const first = rows[0];
  const last = rows.at(-1);
  if (!first || !last) return [];
  const step = 30 * 60 * 1000;
  const counts = new Map(rows.map((r) => [r.at.getTime(), r.count]));
  const out: { at: Date; count: number }[] = [];
  for (let t = first.at.getTime(); t <= last.at.getTime() && out.length < 48; t += step) {
    out.push({ at: new Date(t), count: counts.get(t) ?? 0 });
  }
  return out;
}
