import { z } from "zod";
import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { asUser, type Db } from "../../db.js";
import { HttpError } from "../../errors.js";
import { checkLimit } from "../../limits.js";

/** The answers to "How did you hear about Meetbry?" in onboarding. */
export const HEARD_FROM = ["friend", "shared_link", "social_media", "app_store", "venue_or_event", "other"] as const;

const feedbackBody = z
  .object({
    kind: z.enum(["love", "problem", "idea", "nps", "heard_from", "leaving"]),
    /** 0-10, only for kind "nps". */
    score: z.number().int().min(0).max(10).optional(),
    body: z.string().trim().min(1).max(2000).optional(),
    screen: z.string().trim().max(40).optional(),
    platform: z.enum(["android", "ios", "web"]),
    app_version: z.string().trim().max(20).optional(),
  })
  .strict();

/** The kinds written in Send feedback, which the sender can follow afterwards. */
export const WRITTEN_KINDS = ["love", "problem", "idea"] as const;
export const FEEDBACK_STATUSES = ["received", "planned", "shipped"] as const;

const myFeedback = z.object({
  id: z.guid(),
  kind: z.enum(WRITTEN_KINDS),
  body: z.string(),
  /** received: read, nothing decided yet; planned: we're going to do it; shipped: it's in the app. */
  status: z.enum(FEEDBACK_STATUSES),
  status_changed_at: z.date().nullable(),
  /** A moderator marked it as one of the most helpful messages. */
  helpful: z.boolean(),
  /** A short reply from us, when there is one. */
  note: z.string().nullable(),
  created_at: z.date(),
});

/**
 * What people tell us themselves (see the feedback migrations and
 * docs/analytics.md). People can follow what happened to what they wrote in
 * Send feedback; nobody else's feedback is ever shown to them.
 */
export const feedbackRoutes: FastifyPluginAsyncZod<{ db: Db }> = async (app, { db }) => {
  app.post("/feedback", {
    schema: { body: feedbackBody, response: { 204: z.null() } },
  }, async (request, reply) => {
    const me = request.userId;
    const { kind, score, body, screen, platform, app_version } = request.body;
    if (kind === "nps" && score === undefined) throw new HttpError(400, "Pick a score from 0 to 10");
    if (kind !== "nps" && score !== undefined) throw new HttpError(400, "Only the recommend question takes a score");
    if (kind !== "nps" && !body) throw new HttpError(400, "Write a few words first");
    if (kind === "heard_from" && !(HEARD_FROM as readonly string[]).includes(body ?? "")) {
      throw new HttpError(400, "Unknown answer");
    }
    await checkLimit(db, me, "feedback");
    await asUser(db, me, (tx) => tx`
      insert into public.feedback (user_id, kind, score, body, screen, platform, app_version)
      values (${me}, ${kind}, ${score ?? null}, ${body ?? null}, ${screen ?? null}, ${platform}, ${app_version ?? null})
    `);
    return reply.status(204).send(null);
  });

  /**
   * What the user wrote in Send feedback, newest first, with what happened to
   * each. Read as the owner, because feedback has no select grant; the query
   * only ever returns the caller's own rows.
   */
  app.get("/feedback/mine", {
    schema: { response: { 200: z.object({ items: z.array(myFeedback) }) } },
  }, async (request) => {
    const items = await db<z.infer<typeof myFeedback>[]>`
      select id, kind, body, status, status_changed_at, helpful_at is not null as helpful, note, created_at
      from public.feedback
      where user_id = ${request.userId} and kind in ${db(WRITTEN_KINDS)}
      order by created_at desc
      limit 50
    `;
    return { items: [...items] };
  });
};
