import Fastify, { type FastifyInstance } from "fastify";
import cors from "@fastify/cors";
import rateLimit from "@fastify/rate-limit";
import { serializerCompiler, validatorCompiler } from "fastify-type-provider-zod";
import { authenticate, type TokenVerifier } from "./auth.js";
import type { Config } from "./config.js";
import { originMatcher } from "./cors.js";
import type { Db } from "./db.js";
import { registerErrorHandler } from "./errors.js";
import type { ErrorReporter } from "./monitoring.js";
import type { MediaStorage } from "./storage.js";
import { chatRoutes } from "./modules/chat/routes.js";
import { commentsRoutes } from "./modules/comments/routes.js";
import { eventsRoutes } from "./modules/events/routes.js";
import { feedRoutes } from "./modules/feed/routes.js";
import { feedbackRoutes } from "./modules/feedback/routes.js";
import { insightsRoutes } from "./modules/insights/routes.js";
import { legalRoutes } from "./modules/legal/routes.js";
import { moderationRoutes } from "./modules/moderation/routes.js";
import { notificationsRoutes } from "./modules/notifications/routes.js";
import { recommendRoutes } from "./modules/recommend/routes.js";
import { postsRoutes } from "./modules/posts/routes.js";
import { usersRoutes } from "./modules/users/routes.js";
import { publicShareLinkRoutes, shareLinkRoutes } from "./modules/sharelinks/routes.js";
import { publicVisitRoutes, visitStatsRoutes } from "./modules/visits/routes.js";
import { webRoutes } from "./modules/web/routes.js";

export interface AppDeps {
  config: Config;
  db: Db;
  verifyToken: TokenVerifier;
  /** Null when R2 isn't configured; uploads then return 503. */
  storage: MediaStorage | null;
  /** Gets unexpected (500) errors, e.g. to send them to Sentry. */
  reportError?: ErrorReporter;
}

/** Builds the API without starting it, so tests can drive it with inject(). */
export async function buildApp({ config, db, verifyToken, storage, reportError }: AppDeps): Promise<FastifyInstance> {
  const app = Fastify({
    logger: {
      level: config.LOG_LEVEL,
      redact: ["req.headers.authorization", "req.headers.cookie"],
    },
    trustProxy: config.NODE_ENV === "production",
  });

  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);
  registerErrorHandler(app, reportError);

  // The web app runs on another origin. Sign-in is a bearer token, never a cookie,
  // so no credentials mode is needed and other sites can't act as a signed-in user.
  const allowOrigin = originMatcher(config.WEB_ORIGINS);
  await app.register(cors, {
    origin: (origin, done) => done(null, origin !== undefined && allowOrigin(origin)),
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE"],
    allowedHeaders: ["authorization", "content-type"],
    maxAge: 86_400,
  });

  await app.register(rateLimit, { max: config.RATE_LIMIT_PER_MINUTE, timeWindow: "1 minute" });

  app.get("/health", async () => ({ status: "ok" }));
  await app.register(legalRoutes, { contactEmail: config.CONTACT_EMAIL });
  await app.register(webRoutes, {
    db,
    supabaseUrl: config.SUPABASE_URL,
    publishableKey: config.SUPABASE_PUBLISHABLE_KEY,
    mediaBaseUrl: config.MEDIA_BASE_URL,
  });

  await app.register(publicShareLinkRoutes, { db, mediaBaseUrl: config.MEDIA_BASE_URL });
  await app.register(publicVisitRoutes, { db });

  // Everything below requires a signed-in user. The user id comes only from
  // the verified token, never from the request body or query.
  await app.register(async (authed) => {
    authed.decorateRequest("userId", "");
    authed.addHook("preHandler", authenticate(verifyToken));
    await authed.register(usersRoutes, { db, mediaBaseUrl: config.MEDIA_BASE_URL });
    await authed.register(eventsRoutes, { db, mediaBaseUrl: config.MEDIA_BASE_URL });
    await authed.register(postsRoutes, { db, storage, mediaBaseUrl: config.MEDIA_BASE_URL });
    await authed.register(commentsRoutes, { db, mediaBaseUrl: config.MEDIA_BASE_URL });
    await authed.register(feedRoutes, { db, mediaBaseUrl: config.MEDIA_BASE_URL });
    await authed.register(recommendRoutes, { db, mediaBaseUrl: config.MEDIA_BASE_URL });
    await authed.register(chatRoutes, { db, mediaBaseUrl: config.MEDIA_BASE_URL });
    await authed.register(moderationRoutes, { db, mediaBaseUrl: config.MEDIA_BASE_URL });
    await authed.register(notificationsRoutes, { db, mediaBaseUrl: config.MEDIA_BASE_URL });
    await authed.register(feedbackRoutes, { db });
    await authed.register(insightsRoutes, { db, proForEveryone: config.HOST_INSIGHTS_PRO_FOR_EVERYONE });
    await authed.register(shareLinkRoutes, { db });
    await authed.register(visitStatsRoutes, { db });
  });

  return app;
}
