import { describe, expect, it } from "vitest";
import type { Db } from "../../src/db.js";
import { childSafetyPage, privacyPage, termsPage } from "../../src/modules/legal/pages.js";
import { createTestApp } from "../helpers.js";

describe("privacy policy and terms", () => {
  it("are public web pages", async () => {
    const { app } = await createTestApp({} as Db);
    for (const url of ["/privacy", "/terms", "/child-safety"]) {
      const res = await app.inject({ method: "GET", url });
      expect(res.statusCode, url).toBe(200);
      expect(res.headers["content-type"]).toMatch(/^text\/html/);
    }
    await app.close();
  });

  it("show the contact email, escaped", () => {
    expect(privacyPage("hello@partynearme.app")).toContain('href="mailto:hello@partynearme.app"');
    expect(termsPage('a"<b>@x.y')).not.toContain('a"<b>');
    expect(privacyPage()).toContain("store listing");
  });

  it("explain how to delete the account", () => {
    expect(privacyPage()).toContain("Delete account");
  });

  it("list their sections with links, for reading on a phone", () => {
    const html = privacyPage();
    expect(html).toContain('<nav class="contents"');
    expect(html).toContain('<a href="#delete">Deleting your account</a>');
    expect(html).toContain('<h2 id="what-we-collect">What we collect</h2>');
  });

  it("drop their own title inside the apps", async () => {
    const { app } = await createTestApp({} as Db);
    const res = await app.inject({ method: "GET", url: "/privacy?embed=1" });
    expect(res.body).toContain('<body class="embed">');
    const dark = await app.inject({ method: "GET", url: "/privacy?embed=1&theme=dark" });
    expect(dark.body).toContain("color-scheme: dark;");
    const plain = await app.inject({ method: "GET", url: "/privacy" });
    expect(plain.body).toContain("<body>");
    await app.close();
  });

  it("publish child safety standards with a contact", () => {
    const html = childSafetyPage("help@meetbry.com");
    expect(html).toContain("child sexual abuse and exploitation");
    expect(html).toContain('href="mailto:help@meetbry.com"');
  });
});
