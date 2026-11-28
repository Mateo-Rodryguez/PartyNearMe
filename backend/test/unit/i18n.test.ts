import Fastify from "fastify";
import { describe, expect, it } from "vitest";
import { HttpError, registerErrorHandler } from "../../src/errors.js";
import { LOCALES, pickLocale, push, pushKeys } from "../../src/i18n.js";

describe("languages", () => {
  it("matches phone and browser languages to the ones we have", () => {
    expect(pickLocale("es-419")).toBe("es");
    expect(pickLocale("es_EC")).toBe("es");
    expect(pickLocale("fr-FR,es;q=0.8,en;q=0.5")).toBe("es");
    expect(pickLocale("en;q=0.5,es;q=0.9")).toBe("es");
    expect(pickLocale("de")).toBe("en");
    expect(pickLocale("")).toBe("en");
    expect(pickLocale(undefined)).toBe("en");
  });

  it("has every push text in every language", () => {
    for (const locale of LOCALES) expect(pushKeys(locale).sort()).toEqual(pushKeys("en").sort());
  });

  it("fills in names", () => {
    expect(push("es", "commented", { name: "Ana" })).toBe("Ana comentó");
    expect(push("en", "starts_in_minutes_at", { minutes: 30, venue: "The Roof" })).toBe("Starts in 30 min at The Roof");
  });

  it("sends error messages in the app's language", async () => {
    const app = Fastify({ logger: false });
    registerErrorHandler(app);
    app.get("/x", async () => {
      throw new HttpError(404, "Post not found");
    });
    const es = await app.inject({ method: "GET", url: "/x", headers: { "accept-language": "es-EC,es;q=0.9" } });
    expect(es.json()).toMatchObject({ message: "No encontramos la publicación" });
    const en = await app.inject({ method: "GET", url: "/x" });
    expect(en.json()).toMatchObject({ message: "Post not found" });
    await app.close();
  });
});
