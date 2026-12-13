import type { FastifyPluginAsync } from "fastify";
import { childSafetyPage, embedded, privacyPage, termsPage } from "./pages.js";

/** Public pages (no sign-in): the stores and the app link to them. */
export const legalRoutes: FastifyPluginAsync<{ contactEmail: string | undefined }> = async (app, { contactEmail }) => {
  const pages = {
    "/privacy": privacyPage(contactEmail),
    "/terms": termsPage(contactEmail),
    "/child-safety": childSafetyPage(contactEmail),
  };
  for (const [url, html] of Object.entries(pages)) {
    // ?embed=1 is how the apps show it in their own screen, under their own title bar;
    // &theme=dark|light matches the app's look.
    app.get<{ Querystring: { embed?: string; theme?: string } }>(url, (request, reply) =>
      reply
        .type("text/html; charset=utf-8")
        .send(request.query.embed === "1" ? embedded(html, request.query.theme) : html),
    );
  }
};
