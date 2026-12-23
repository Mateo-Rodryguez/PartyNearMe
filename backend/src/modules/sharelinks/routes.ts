import { z } from "zod";
import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { asUser, type Db } from "../../db.js";
import { HttpError } from "../../errors.js";
import { pictureUrl } from "../media.js";
import { inviteNotFoundPage, invitePage, type InviteFlyer } from "./page.js";
import { shareCsp } from "../web/share.js";

/**
 * Party share links: meetbry.com/i/<token>.
 *
 * People without an account see what a flyer on a lamppost would show: the
 * title, time, cover, the host's name and picture, the rough area (about a
 * kilometre) and how many are going. A public party's flyer also has the venue
 * and exact spot, so guests can get directions without signing in (Mateo,
 * 2026-12-23); anyone signed in can see them anyway. A private party's never
 * does, and its description is left out too, since hosts sometimes write the
 * address there. Never who is going, the host's profile or other parties.
 * See docs/security.md.
 */

const tokenParams = z.object({ token: z.string().regex(/^[0-9a-f]{32}$/) });
const eventParams = z.object({ id: z.guid() });

export const inviteFlyer = z.object({
  title: z.string(),
  description: z.string().nullable(),
  starts_at: z.date(),
  ends_at: z.date().nullable(),
  status: z.enum(["published", "cancelled"]),
  is_private: z.boolean(),
  cover_url: z.string().nullable(),
  interest_id: z.number().int().nullable(),
  ticket_url: z.string().nullable(),
  host: z.object({ name: z.string(), avatar_url: z.string().nullable() }),
  /** Rounded to two decimals (about a kilometre): the area, not the door. */
  area: z.object({ lat: z.number(), lng: z.number() }),
  /** Where it is, for directions: public parties only, null for private ones. */
  place: z.object({ venue_name: z.string().nullable(), lat: z.number(), lng: z.number() }).nullable(),
  going_count: z.number().int(),
});

/** Per IP, on top of the API's general limit: enough for people, slow for scrapers. */
const publicLimit = { rateLimit: { max: 30, timeWindow: "1 minute" } };

/** Pages and data anyone can open with a share link, no sign-in. */
export const publicShareLinkRoutes: FastifyPluginAsyncZod<{ db: Db; mediaBaseUrl: string | undefined }> = async (
  app,
  { db, mediaBaseUrl },
) => {
  // Runs as the owner (the token is the permission), so it picks only flyer fields itself.
  const loadFlyer = async (token: string): Promise<InviteFlyer | undefined> => {
    const [row] = await db<InviteFlyer[]>`
      select e.title, case when e.is_private then null else e.description end as description,
             e.starts_at, e.ends_at, e.status, e.is_private, e.interest_id, e.ticket_url,
             ${pictureUrl(db, mediaBaseUrl, "e.cover_variants", "1080")} as cover_url,
             json_build_object(
               'name', coalesce(p.display_name, '@' || p.username, 'The host'),
               'avatar_url', ${pictureUrl(db, mediaBaseUrl, "p.avatar_variants", "150")}) as host,
             json_build_object(
               'lat', round(extensions.st_y(e.location::extensions.geometry)::numeric, 2)::float8,
               'lng', round(extensions.st_x(e.location::extensions.geometry)::numeric, 2)::float8) as area,
             case when e.is_private then null else json_build_object(
               'venue_name', e.venue_name,
               'lat', extensions.st_y(e.location::extensions.geometry),
               'lng', extensions.st_x(e.location::extensions.geometry)) end as place,
             (select count(*)::int from public.rsvps r where r.event_id = e.id and r.status = 'going') as going_count
      from public.events e join public.profiles p on p.id = e.organiser_id
      where e.share_token = ${token} and e.status in ('published', 'cancelled')
    `;
    return row;
  };

  app.get("/public/invites/:token", {
    config: publicLimit,
    schema: { params: tokenParams, response: { 200: inviteFlyer } },
  }, async (request, reply) => {
    const flyer = await loadFlyer(request.params.token);
    if (!flyer) throw new HttpError(404, "This link isn't working any more. Ask the host for a new one.");
    return reply.header("cache-control", "public, max-age=60").send(flyer);
  });

  // The same flyer as a plain page with link-preview tags, for WhatsApp,
  // iMessage and friends (the website asks for it when a preview bot visits).
  app.get("/i/:token", { config: publicLimit }, async (request, reply) => {
    const parsed = tokenParams.safeParse(request.params);
    const flyer = parsed.success ? await loadFlyer(parsed.data.token) : undefined;
    const send = (status: number, body: string) =>
      reply
        .status(status)
        .type("text/html; charset=utf-8")
        .header("content-security-policy", shareCsp(mediaBaseUrl))
        .header("cache-control", status === 200 ? "public, max-age=60" : "no-store")
        .send(body);
    if (!flyer || !parsed.success) return send(404, inviteNotFoundPage());
    return send(200, invitePage(flyer, `https://meetbry.com/i/${parsed.data.token}`));
  });
};

/** Signed-in parts: opening a link in the app, and the host turning it off or renewing it. */
export const shareLinkRoutes: FastifyPluginAsyncZod<{ db: Db }> = async (app, { db }) => {
  /** The party a link leads to, for someone signed in. Hidden from people the host blocked. */
  app.get("/invites/:token", {
    schema: { params: tokenParams, response: { 200: z.object({ event_id: z.guid() }) } },
  }, async (request) => {
    const me = request.userId;
    const [row] = await db<{ event_id: string }[]>`
      select e.id as event_id from public.events e
      where e.share_token = ${request.params.token} and e.status in ('published', 'cancelled')
        and not exists (select 1 from public.blocks b where b.blocker_id = e.organiser_id and b.blocked_id = ${me})
    `;
    if (!row) throw new HttpError(404, "This link isn't working any more. Ask the host for a new one.");
    return row;
  });

  const setToken = async (me: string, id: string, fresh: boolean) => {
    // The host check runs as the user (RLS); the write as the owner, since no client may choose a token.
    const [own] = await asUser(db, me, (tx) => tx`
      select 1 from public.events where id = ${id} and organiser_id = ${me} and status <> 'removed'
    `);
    if (!own) throw new HttpError(404, "Event not found");
    const [row] = await db<{ share_token: string | null }[]>`
      update public.events
      set share_token = ${fresh ? db`replace(gen_random_uuid()::text, '-', '')` : db`null`}
      where id = ${id} and organiser_id = ${me}
      returning share_token
    `;
    return { share_token: row?.share_token ?? null };
  };

  /** A new link for the party; the old one stops working at once. Host only. */
  app.post("/events/:id/share-link", {
    schema: { params: eventParams, response: { 200: z.object({ share_token: z.string().nullable() }) } },
  }, (request) => setToken(request.userId, request.params.id, true));

  /** Turns the party's link off. Host only. */
  app.delete("/events/:id/share-link", {
    schema: { params: eventParams, response: { 200: z.object({ share_token: z.string().nullable() }) } },
  }, (request) => setToken(request.userId, request.params.id, false));
};
