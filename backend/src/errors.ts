import type { FastifyError, FastifyInstance } from "fastify";
import { hasZodFastifySchemaValidationErrors } from "fastify-type-provider-zod";
import { errorMessage, pickLocale } from "./i18n.js";
import { noReporter, type ErrorReporter } from "./monitoring.js";

/** Client-facing errors with a status code and a message that is safe to show. */
export class HttpError extends Error {
  constructor(
    readonly statusCode: number,
    message: string,
  ) {
    super(message);
  }
}

// Postgres error codes that are the client's fault, mapped to HTTP.
const pgErrors: Record<string, [number, string]> = {
  "23505": [409, "Already exists"],
  "23503": [400, "Refers to something that does not exist"],
  "23514": [400, "Invalid value"],
  "22P02": [400, "Invalid value"],
  "42501": [403, "Not allowed"],
  // Raised by our own database functions with a message meant for the client.
  "22023": [400, ""],
  P0002: [404, ""],
  PN403: [403, ""],
};

export function registerErrorHandler(app: FastifyInstance, report: ErrorReporter = noReporter): void {
  app.setErrorHandler((err: FastifyError & { code?: string }, request, reply) => {
    // Messages are shown to people, so they follow the app's language (Accept-Language).
    const say = (message: string) => errorMessage(pickLocale(request.headers["accept-language"]), message);
    if (hasZodFastifySchemaValidationErrors(err)) {
      return reply.status(400).send({
        error: "invalid_request",
        message: say("Request is invalid"),
        issues: err.validation.map((v) => ({ path: v.instancePath, message: v.message })),
      });
    }
    if (err instanceof HttpError) {
      return reply.status(err.statusCode).send({ error: "request_failed", message: say(err.message) });
    }
    const pg = err.code ? pgErrors[err.code] : undefined;
    if (pg) {
      return reply.status(pg[0]).send({ error: "request_failed", message: say(pg[1] || err.message) });
    }
    const status = err.statusCode ?? 500;
    if (status >= 500) {
      request.log.error({ err }, "request failed");
      // The route pattern (e.g. /posts/:id), not the URL, so no ids or query strings leave the server.
      report(err, { method: request.method, route: request.routeOptions.url, userId: request.userId || undefined });
      return reply.status(500).send({ error: "internal", message: say("Something went wrong") });
    }
    return reply.status(status).send({ error: "request_failed", message: say(err.message) });
  });
}
