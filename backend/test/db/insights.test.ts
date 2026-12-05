import { describe, expect, it } from "vitest";
import { useDbApp } from "./context.js";

const ctx = useDbApp();

const LONDON = { lat: 51.5072, lng: -0.1276 };
/** About 1.4 km east of the venue. */
const FAR = { lat: 51.5072, lng: -0.1076 };

/** A published public party in central London, starting `hours` from now (negative: already started). */
async function party(host: string, hours: number, title = "Party") {
  const [row] = await ctx.db<{ id: string }[]>`
    insert into public.events (organiser_id, title, starts_at, location, status)
    values (${host}, ${title}, now() + ${`${hours} hours`}::interval,
            extensions.st_point(${LONDON.lng}, ${LONDON.lat}, 4326)::extensions.geography, 'published')
    returning id
  `;
  if (!row) throw new Error("insert returned no row");
  return row.id;
}

const going = (userId: string, eventId: string) =>
  ctx.db`insert into public.rsvps (event_id, user_id, status) values (${eventId}, ${userId}, 'going')`;

const users = (n: number) => Promise.all(Array.from({ length: n }, () => ctx.createUser()));

type Insights = {
  tier: string;
  pro_included: boolean;
  started: boolean;
  summary: Record<string, number | null>;
  pro: {
    rsvp_timing: { bucket: string; going: number }[];
    arrivals: { at: string; count: number }[];
    peak_arrival: string | null;
    sources: { source: string; guests: number }[];
    repeat_guests: number;
    previous: { events: { id: string; going: number; checked_in: number }[]; avg_going: number | null; avg_checked_in: number | null };
  } | null;
};
const insightsOf = async (userId: string, eventId: string) => {
  const res = await ctx.as(userId, { method: "GET", url: `/events/${eventId}/insights` });
  expect(res.statusCode, res.body).toBe(200);
  return res.json() as Insights;
};

describe("checking in", () => {
  it("lets a guest going check in only near the venue while the party is on", async () => {
    const [host, guest, maybe] = (await users(3)) as [string, string, string];
    const later = await party(host, 5);
    const now = await party(host, -1);
    await going(guest, later);
    await going(guest, now);
    await ctx.db`insert into public.rsvps (event_id, user_id, status) values (${now}, ${maybe}, 'interested')`;

    const checkIn = (userId: string, eventId: string, at: { lat: number; lng: number; accuracy?: number } = LONDON) =>
      ctx.as(userId, { method: "PUT", url: `/events/${eventId}/check-in`, payload: at });

    expect((await checkIn(guest, later)).json().message).toMatch(/while the party is on/);
    expect((await checkIn(guest, now, FAR)).json().message).toMatch(/at the party/);
    // A precise fix 1.4 km out is still too far.
    expect((await checkIn(guest, now, { ...FAR, accuracy: 30 })).json().message).toMatch(/at the party/);
    expect((await checkIn(maybe, now)).statusCode).toBe(409);
    expect((await checkIn(host, now)).statusCode).toBe(400);

    // An approximate-location phone (about 2 km out) gets room for its own error.
    const ok = await checkIn(guest, now, { ...FAR, accuracy: 2000 });
    expect(ok.statusCode, ok.body).toBe(200);
    expect(ok.json().checked_in_by_me).toBe(true);
    expect((await checkIn(guest, now)).statusCode).toBe(200); // twice is fine
    const [{ n }] = await ctx.db`select count(*)::int as n from public.check_ins where event_id = ${now}` as unknown as [{ n: number }];
    expect(n).toBe(1);
  });

  it("lets the host tick guests off the list and untick a mistap", async () => {
    const [host, guest, stranger] = (await users(3)) as [string, string, string];
    const ev = await party(host, 1);
    const early = await party(host, 5);
    await going(guest, ev);
    await going(guest, early);

    const tick = (userId: string, eventId: string, who: string, method = "PUT") =>
      ctx.as(userId, { method: method as "PUT", url: `/events/${eventId}/guests/${who}/check-in` });

    expect((await tick(host, ev, stranger)).statusCode).toBe(404);
    expect((await tick(stranger, ev, guest)).statusCode).toBe(404);
    expect((await tick(host, early, guest)).statusCode).toBe(409);
    expect((await tick(host, ev, guest)).statusCode).toBe(204);

    const list = (await ctx.as(host, { method: "GET", url: `/events/${ev}/guests` })).json();
    expect(list.going).toEqual([expect.objectContaining({ id: guest, checked_in: true })]);

    expect((await tick(host, ev, guest, "DELETE")).statusCode).toBe(204);
    const after = (await ctx.as(host, { method: "GET", url: `/events/${ev}/guests` })).json();
    expect(after.going[0].checked_in).toBe(false);
  });
});

describe("GET /events/:id/insights", () => {
  it("is only for the host", async () => {
    const [host, other] = (await users(2)) as [string, string];
    const ev = await party(host, 24);
    expect((await ctx.as(other, { method: "GET", url: `/events/${ev}/insights` })).statusCode).toBe(404);
    expect((await ctx.as(host, { method: "GET", url: `/events/${crypto.randomUUID()}/insights` })).statusCode).toBe(404);
  });

  it("counts reach, RSVPs and show-ups, without the host's own activity", async () => {
    const [host, a, b, c, d] = (await users(5)) as [string, string, string, string, string];
    const ev = await party(host, -2);
    const log = (userId: string, events: Record<string, unknown>[]) =>
      ctx.as(userId, { method: "POST", url: "/interactions", payload: { events } });
    await log(a, [{ kind: "impression", event_id: ev, surface: "nearby" }, { kind: "open", event_id: ev, surface: "nearby" }]);
    await log(b, [{ kind: "impression", event_id: ev, surface: "for_you_parties" }, { kind: "impression", event_id: ev, surface: "feed" }]);
    await log(c, [{ kind: "share", event_id: ev }]);
    await log(host, [{ kind: "open", event_id: ev, surface: "profile" }]);
    await ctx.db`insert into public.share_link_views (kind, target_id, views) values ('party', ${ev}, 3)`;
    await ctx.db`insert into public.saved_events (user_id, event_id) values (${d}, ${ev})`;
    for (const u of [a, b, c, d]) await going(u, ev);
    await ctx.db`insert into public.check_ins (event_id, user_id, method) values (${ev}, ${a}, 'self'), (${ev}, ${b}, 'host')`;

    const r = await insightsOf(host, ev);
    expect(r).toMatchObject({ tier: "free", pro_included: true, started: true });
    expect(r.summary).toEqual({
      seen_by: 2, opened_by: 1, saves: 1, shares: 1, link_opens: 3, invites_sent: 0,
      going: 4, interested: 0, requested: 0, checked_in: 2, show_up_rate: 0.5,
    });
  });

  it("says where guests found it, when they RSVP'd and arrived, and who came back", async () => {
    const [host, invited, nearby, forYou, nowhere, regular] = (await users(6)) as [string, string, string, string, string, string];
    const last = await party(host, -24 * 7, "Last week");
    const ev = await party(host, -3, "Tonight");
    // A party starting after this one isn't "previous".
    await party(host, 24 * 7, "Next week");
    await going(regular, last);
    await ctx.db`insert into public.check_ins (event_id, user_id, method) values (${last}, ${regular}, 'host')`;

    // An invite in chat, before they said yes.
    const conv = (await ctx.as(host, { method: "POST", url: "/conversations", payload: { user_id: invited } })).json() as { id: string };
    await ctx.db`insert into public.messages (conversation_id, sender_id, body, event_id, created_at)
                 values (${conv.id}, ${host}, 'Come!', ${ev}, now() - interval '10 days')`;
    const seen = (userId: string, surface: string, ago: string) => ctx.db`
      insert into public.interactions (user_id, kind, event_id, surface, created_at)
      values (${userId}, 'impression', ${ev}, ${surface}, now() - ${ago}::interval)`;
    await seen(nearby, "nearby", "4 days");
    await seen(forYou, "feed", "1 day"); // seen in the feed later...
    await seen(forYou, "for_you_parties", "30 days"); // ...but first in For you
    const rsvp = (userId: string, ago: string) => ctx.db`
      insert into public.rsvps (event_id, user_id, status, created_at) values (${ev}, ${userId}, 'going', now() - ${ago}::interval)`;
    await rsvp(invited, "9 days");
    await rsvp(nearby, "3 days");
    await rsvp(forYou, "25 days");
    await rsvp(nowhere, "2 hours");
    await rsvp(regular, "4 hours");
    const arrive = (userId: string, ago: string) => ctx.db`
      insert into public.check_ins (event_id, user_id, method, created_at) values (${ev}, ${userId}, 'self', now() - ${ago}::interval)`;
    await arrive(invited, "150 minutes");
    // Two in the same half hour, wherever the clock is: a few minutes into the
    // half hour that started 90 to 120 minutes ago.
    const sameSlot = (userId: string, minutes: number) => ctx.db`
      insert into public.check_ins (event_id, user_id, method, created_at)
      values (${ev}, ${userId}, 'self', date_bin('30 minutes', now() - interval '90 minutes', 'epoch') + ${minutes} * interval '1 minute')`;
    await sameSlot(nearby, 5);
    await sameSlot(regular, 10);

    const r = await insightsOf(host, ev);
    const pro = r.pro;
    if (!pro) throw new Error("pro insights missing");
    expect(pro.sources).toEqual(expect.arrayContaining([
      { source: "invite", guests: 1 },
      { source: "nearby", guests: 1 },
      { source: "for_you", guests: 1 },
      { source: "other", guests: 2 },
    ]));
    expect(pro.sources[0]).toEqual({ source: "other", guests: 2 });
    expect(Object.fromEntries(pro.rsvp_timing.map((t) => [t.bucket, t.going]))).toEqual({
      over_3_weeks: 1, "1_3_weeks": 1, "2_7_days": 1, "1_2_days": 0, last_day: 2,
    });
    expect(pro.repeat_guests).toBe(1);
    // Half-hour buckets from the first arrival to the last, gaps filled.
    expect(pro.arrivals.reduce((n, a) => n + a.count, 0)).toBe(3);
    expect(pro.arrivals.length).toBeGreaterThanOrEqual(3);
    expect(Math.max(...pro.arrivals.map((a) => a.count))).toBe(2);
    expect(pro.peak_arrival).toBe(pro.arrivals.find((a) => a.count === 2)?.at);
    expect(pro.previous.events).toEqual([expect.objectContaining({ id: last, going: 1, checked_in: 1 })]);
    expect(pro.previous).toMatchObject({ avg_going: 1, avg_checked_in: 1 });
    expect(r.summary.show_up_rate).toBe(0.6);
  });

  it("has no show-up rate before the party starts", async () => {
    const [host, guest] = (await users(2)) as [string, string];
    const ev = await party(host, 24);
    await going(guest, ev);
    const r = await insightsOf(host, ev);
    expect(r.started).toBe(false);
    expect(r.summary.show_up_rate).toBeNull();
    expect(r.pro?.arrivals).toEqual([]);
    expect(r.pro?.peak_arrival).toBeNull();
  });
});
