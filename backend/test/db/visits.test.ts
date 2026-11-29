import { describe, expect, it } from "vitest";
import { useDbApp } from "./context.js";

const ctx = useDbApp();

const browser = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) Mobile/15E148 Safari/604.1";
const visit = (payload: object, ua: string | undefined = browser) =>
  ctx.app.inject({ method: "POST", url: "/visits", payload, headers: ua ? { "user-agent": ua } : {} });

describe("visits", () => {
  it("counts the website and both apps per day, signed in or not, without signing in", async () => {
    await ctx.db`delete from public.visits`;
    expect((await visit({ platform: "web", signed_in: false })).statusCode).toBe(204);
    await visit({ platform: "web", signed_in: false });
    await visit({ platform: "web", signed_in: true });
    // The apps' HTTP clients send no browser user agent, and still count.
    await visit({ platform: "android", signed_in: true }, "okhttp/4.12.0");
    await visit({ platform: "ios", signed_in: false }, undefined);
    // A crawler running the website's code doesn't.
    await visit({ platform: "web", signed_in: false }, "Mozilla/5.0 (compatible; Googlebot/2.1)");
    await visit({ platform: "web", signed_in: false }, "Mozilla/5.0 HeadlessChrome/130.0.0.0");

    const rows = await ctx.db<{ platform: string; signed_in: boolean; visits: number }[]>`
      select platform, signed_in, visits from public.visits where day = current_date order by platform, signed_in
    `;
    expect([...rows]).toEqual([
      { platform: "android", signed_in: true, visits: 1 },
      { platform: "ios", signed_in: false, visits: 1 },
      { platform: "web", signed_in: false, visits: 2 },
      { platform: "web", signed_in: true, visits: 1 },
    ]);
  });

  it("refuses anything but a platform and whether someone is signed in", async () => {
    expect((await visit({ platform: "windows", signed_in: false })).statusCode).toBe(400);
    expect((await visit({ platform: "web", signed_in: false, user_id: "x" })).statusCode).toBe(400);
    expect((await visit({ platform: "web" })).statusCode).toBe(400);
  });

  it("gives moderators the all-time total, per platform and per day", async () => {
    await ctx.db`delete from public.visits`;
    await ctx.db`
      insert into public.visits (day, platform, signed_in, visits) values
        (current_date - 400, 'web', false, 50),
        (current_date - 1, 'android', true, 3),
        (current_date, 'web', true, 2),
        (current_date, 'web', false, 5)
    `;
    const me = await ctx.createUser();
    const url = "/moderation/visits?days=7";
    expect((await ctx.as(me, { method: "GET", url })).statusCode).toBe(403);
    await ctx.db`insert into public.moderators (user_id) values (${me})`;
    const res = await ctx.as(me, { method: "GET", url });
    expect(res.statusCode, res.body).toBe(200);
    const stats = res.json() as { total: number; since: string; by_platform: unknown[]; by_day: { day: string }[] };
    expect(stats.total).toBe(60);
    expect(stats.by_platform).toEqual([
      { platform: "web", visits: 57, signed_in: 2 },
      { platform: "android", visits: 3, signed_in: 3 },
      { platform: "ios", visits: 0, signed_in: 0 },
    ]);
    expect(stats.by_day.map((d) => d.day)).toHaveLength(2); // the 400-day-old row is all-time only
    expect(stats.by_day[0]).toMatchObject({ platform: "web", visits: 7, signed_in: 2 });
    expect(stats.since).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
});
