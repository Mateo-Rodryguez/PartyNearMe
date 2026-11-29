import { z } from "zod";
import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import type { Db } from "../../db.js";
import { HttpError } from "../../errors.js";
import { isModerator } from "../moderation/routes.js";
import { isPreviewBot } from "../web/share.js";

export const PLATFORMS = ["web", "android", "ios"] as const;

const visitBody = z
  .object({
    platform: z.enum(PLATFORMS),
    signed_in: z.boolean(),
  })
  .strict();

/** Per IP, on top of the API's general limit: a person opens the app a few times an hour, not dozens a minute. */
const visitLimit = { rateLimit: { max: 20, timeWindow: "1 minute" } };

/**
 * Counts the website or an app being opened (see the visits migration and
 * docs/analytics.md), for anyone, signed in or not. Only a number per day,
 * platform and signed-in or not goes in: nobody's id, IP or location. Sent
 * whatever "Share usage stats" says, because it holds nothing about anyone.
 */
export const publicVisitRoutes: FastifyPluginAsyncZod<{ db: Db }> = async (app, { db }) => {
  app.post("/visits", {
    config: visitLimit,
    schema: { body: visitBody, response: { 204: z.null() } },
  }, async (request, reply) => {
    const { platform, signed_in } = request.body;
    // Crawlers and headless browsers that run the website's code aren't people.
    // The apps' own HTTP clients aren't browsers, so they skip this check.
    if (platform !== "web" || !isPreviewBot(request.headers["user-agent"])) {
      try {
        await db`
          insert into public.visits (platform, signed_in) values (${platform}, ${signed_in})
          on conflict (day, platform, signed_in) do update set visits = visits.visits + 1
        `;
      } catch (err) {
        // A count is never worth an error on someone's screen.
        request.log.warn({ err }, "could not count a visit");
      }
    }
    return reply.status(204).send(null);
  });
};

const platformTotal = z.object({
  platform: z.enum(PLATFORMS),
  visits: z.number().int(),
  signed_in: z.number().int(),
});

/** All-time and recent visit counts, for moderators. Counts only. */
export const visitStatsRoutes: FastifyPluginAsyncZod<{ db: Db }> = async (app, { db }) => {
  app.get("/moderation/visits", {
    schema: {
      querystring: z.object({ days: z.coerce.number().int().min(1).max(365).default(30) }),
      response: {
        200: z.object({
          /** Every visit ever counted, on all three. */
          total: z.number().int(),
          /** The first day anything was counted, so the total has a "since". */
          since: z.string().nullable(),
          by_platform: z.array(platformTotal),
          /** The last `days` days, newest first; days with no visits are left out. */
          by_day: z.array(platformTotal.extend({ day: z.string() })),
        }),
      },
    },
  }, async (request) => {
    if (!(await isModerator(db, request.userId))) throw new HttpError(403, "Moderators only");
    const [totals, byDay] = await Promise.all([
      db<{ platform: (typeof PLATFORMS)[number]; visits: number; signed_in: number; since: string }[]>`
        select platform, sum(visits)::int as visits,
               (coalesce(sum(visits) filter (where signed_in), 0))::int as signed_in,
               to_char(min(day), 'YYYY-MM-DD') as since
        from public.visits group by platform
      `,
      db<{ day: string; platform: (typeof PLATFORMS)[number]; visits: number; signed_in: number }[]>`
        select to_char(day, 'YYYY-MM-DD') as day, platform, sum(visits)::int as visits,
               (coalesce(sum(visits) filter (where signed_in), 0))::int as signed_in
        from public.visits
        where day > current_date - ${request.query.days}::int
        group by day, platform order by day desc, platform
      `,
    ]);
    // Always all three, in the same order, so a platform with none still shows a zero.
    const by_platform = PLATFORMS.map((platform) => {
      const row = totals.find((t) => t.platform === platform);
      return { platform, visits: row?.visits ?? 0, signed_in: row?.signed_in ?? 0 };
    });
    const since = totals.map((t) => t.since).sort()[0] ?? null;
    return {
      total: by_platform.reduce((sum, p) => sum + p.visits, 0),
      since,
      by_platform,
      by_day: [...byDay],
    };
  });
};
