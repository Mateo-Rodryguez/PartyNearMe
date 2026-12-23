import { describe, expect, it } from "vitest";
import { useDbApp } from "./context.js";

const ctx = useDbApp();

const get = (url: string) => ctx.app.inject({ method: "GET", url });

async function party(organiser: string, status = "published", title = "Rooftop <Sunset>") {
  const [row] = await ctx.db<{ id: string }[]>`
    insert into public.events (organiser_id, title, starts_at, venue_name, location, status)
    values (${organiser}, ${title}, '2026-11-07 21:00+00', 'Skyline Bar',
            extensions.st_point(-0.1, 51.5)::extensions.geography, ${status})
    returning id
  `;
  return row?.id ?? "";
}

describe("share link pages", () => {
  it("shows a party's preview to anyone, without signing in", async () => {
    const alice = await ctx.createUser();
    const id = await party(alice);
    const res = await get(`/e/${id}`);
    expect(res.statusCode).toBe(200);
    expect(res.headers["content-type"]).toMatch(/^text\/html/);
    expect(res.headers["content-security-policy"]).toContain("default-src 'none'");
    expect(res.body).toContain(`<meta property="og:title" content="Rooftop &lt;Sunset&gt;">`);
    expect(res.body).toContain("Sat 7 Nov, 21:00 · Skyline Bar");
    expect(res.body).toContain(`href="partynearme://party/${id}"`);
    expect(res.body).not.toContain("<Sunset>");
  });

  it("says cancelled, and hides drafts and removed parties", async () => {
    const alice = await ctx.createUser();
    expect((await get(`/e/${await party(alice, "cancelled")}`)).body).toContain("Cancelled");
    expect((await get(`/e/${await party(alice, "draft")}`)).statusCode).toBe(404);
    expect((await get(`/e/${await party(alice, "removed")}`)).statusCode).toBe(404);
    expect((await get("/e/not-an-id")).statusCode).toBe(404);
  });

  it("shows a visible post with its first photo, and nothing for hidden ones", async () => {
    const alice = await ctx.createUser();
    await ctx.db`update public.profiles set display_name = 'Alice' where id = ${alice}`;
    const [post] = await ctx.db<{ id: string }[]>`
      insert into public.posts (author_id, status, caption) values (${alice}, 'visible', 'What a night') returning id
    `;
    const id = post?.id ?? "";
    await ctx.db`insert into public.post_media (post_id, position, storage_key) values (${id}, 0, ${`media/${id}/0-1080.webp`})`;
    const res = await get(`/p/${id}`);
    expect(res.statusCode).toBe(200);
    expect(res.body).toContain(`content="Alice on Meetbry"`);
    expect(res.body).toContain(`<meta property="og:image" content="https://media.test/media/${id}/0-1080.webp">`);
    expect(res.body).toContain("What a night");

    await ctx.db`update public.posts set status = 'hidden' where id = ${id}`;
    expect((await get(`/p/${id}`)).statusCode).toBe(404);
  });

  it("counts people opening a share link per day, but not preview bots", async () => {
    const alice = await ctx.createUser();
    const id = await party(alice);
    const as = (ua: string) => ctx.app.inject({ method: "GET", url: `/e/${id}`, headers: { "user-agent": ua } });
    await as("WhatsApp/2.23.20.0 A");
    await as("Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) Mobile/15E148 Safari/604.1");
    await as("Mozilla/5.0 (Linux; Android 14; Pixel 8) Chrome/130.0.0.0 Mobile Safari/537.36");
    await ctx.app.inject({ method: "HEAD", url: `/e/${id}`, headers: { "user-agent": "Mozilla/5.0 Safari" } });
    const rows = await ctx.db<{ kind: string; views: number }[]>`
      select kind, views from public.share_link_views where target_id = ${id} and day = current_date
    `;
    expect(rows).toEqual([{ kind: "party", views: 2 }]);
  });
});

describe("party share links (/i/<token>)", () => {
  async function privateParty(organiser: string, description = "Flat 3, 12 Hidden Street") {
    const [row] = await ctx.db<{ id: string; share_token: string }[]>`
      insert into public.events (organiser_id, title, description, starts_at, venue_name, location, status, is_private)
      values (${organiser}, 'House party', ${description}, '2026-11-07 21:00+00', 'My flat',
              extensions.st_point(-0.12345, 51.54321)::extensions.geography, 'published', true)
      returning id, share_token
    `;
    return row ?? { id: "", share_token: "" };
  }

  it("gives every party a random token", async () => {
    const alice = await ctx.createUser();
    const a = await privateParty(alice);
    const b = await privateParty(alice);
    expect(a.share_token).toMatch(/^[0-9a-f]{32}$/);
    expect(a.share_token).not.toBe(b.share_token);
  });

  it("shows people without an account only the flyer: no venue, no exact spot, no guests", async () => {
    const alice = await ctx.createUser();
    const bob = await ctx.createUser();
    await ctx.db`update public.profiles set display_name = 'Alice', username = 'alice' where id = ${alice}`;
    await ctx.db`update public.profiles set display_name = 'Bob Guest' where id = ${bob}`;
    const p = await privateParty(alice);
    await ctx.db`insert into public.rsvps (event_id, user_id, status) values (${p.id}, ${bob}, 'going')`;

    const res = await get(`/public/invites/${p.share_token}`);
    expect(res.statusCode).toBe(200);
    const flyer = res.json();
    expect(flyer).toMatchObject({
      title: "House party",
      description: null,
      is_private: true,
      place: null,
      host: { name: "Alice" },
      area: { lat: 51.54, lng: -0.12 },
      going_count: 1,
    });
    expect(res.body).not.toContain("My flat");
    expect(res.body).not.toContain("Hidden Street");
    expect(res.body).not.toContain("Bob");
    expect(res.body).not.toContain(p.id);
    expect(res.body).not.toContain(alice);

    const page = await get(`/i/${p.share_token}`);
    expect(page.statusCode).toBe(200);
    expect(page.body).toContain(`<meta property="og:title" content="House party">`);
    expect(page.body).toContain(`href="https://meetbry.com/i/${p.share_token}"`);
    expect(page.body).not.toContain("My flat");
    expect(page.body).not.toContain("Hidden Street");
  });

  it("shows a public party's description and where it is, for directions", async () => {
    const alice = await ctx.createUser();
    const id = await party(alice);
    await ctx.db`update public.events set description = 'Bring friends' where id = ${id}`;
    const [row] = await ctx.db<{ share_token: string }[]>`select share_token from public.events where id = ${id}`;
    const flyer = (await get(`/public/invites/${row?.share_token}`)).json();
    expect(flyer.description).toBe("Bring friends");
    expect(flyer.place).toEqual({ venue_name: "Skyline Bar", lat: 51.5, lng: -0.1 });
    expect((await get(`/i/${row?.share_token}`)).body).toContain("Skyline Bar");
  });

  it("stops working once the host turns the link off or makes a new one", async () => {
    const alice = await ctx.createUser();
    const p = await privateParty(alice);
    const renewed = await ctx.as(alice, { method: "POST", url: `/events/${p.id}/share-link` });
    expect(renewed.statusCode).toBe(200);
    const fresh = renewed.json().share_token as string;
    expect(fresh).toMatch(/^[0-9a-f]{32}$/);
    expect(fresh).not.toBe(p.share_token);
    expect((await get(`/public/invites/${p.share_token}`)).statusCode).toBe(404);
    expect((await get(`/i/${p.share_token}`)).statusCode).toBe(404);
    expect((await get(`/public/invites/${fresh}`)).statusCode).toBe(200);

    const off = await ctx.as(alice, { method: "DELETE", url: `/events/${p.id}/share-link` });
    expect(off.json()).toEqual({ share_token: null });
    expect((await get(`/public/invites/${fresh}`)).statusCode).toBe(404);
  });

  it("lets only the host change the link", async () => {
    const alice = await ctx.createUser();
    const mallory = await ctx.createUser();
    const p = await privateParty(alice);
    expect((await ctx.as(mallory, { method: "POST", url: `/events/${p.id}/share-link` })).statusCode).toBe(404);
    expect((await ctx.as(mallory, { method: "DELETE", url: `/events/${p.id}/share-link` })).statusCode).toBe(404);
    expect((await get(`/public/invites/${p.share_token}`)).statusCode).toBe(200);
  });

  it("hides drafts and removed parties, and rejects malformed tokens", async () => {
    const alice = await ctx.createUser();
    const p = await privateParty(alice);
    await ctx.db`update public.events set status = 'removed' where id = ${p.id}`;
    expect((await get(`/public/invites/${p.share_token}`)).statusCode).toBe(404);
    expect((await get("/public/invites/not-a-token")).statusCode).toBe(400);
    expect((await get("/i/not-a-token")).statusCode).toBe(404);
  });

  it("opens the party for signed-in people, but not for someone the host blocked", async () => {
    const alice = await ctx.createUser();
    const bob = await ctx.createUser();
    const eve = await ctx.createUser();
    const p = await privateParty(alice);
    await ctx.db`insert into public.blocks (blocker_id, blocked_id) values (${alice}, ${eve})`;
    const open = await ctx.as(bob, { method: "GET", url: `/invites/${p.share_token}` });
    expect(open.json()).toEqual({ event_id: p.id });
    expect((await ctx.as(eve, { method: "GET", url: `/invites/${p.share_token}` })).statusCode).toBe(404);
  });

  it("gives a private party's token only to its host", async () => {
    const alice = await ctx.createUser();
    const bob = await ctx.createUser();
    const p = await privateParty(alice);
    expect((await ctx.as(alice, { method: "GET", url: `/events/${p.id}` })).json().share_token).toBe(p.share_token);
    expect((await ctx.as(bob, { method: "GET", url: `/events/${p.id}` })).json().share_token).toBeNull();
    const pub = await party(alice);
    expect((await ctx.as(bob, { method: "GET", url: `/events/${pub}` })).json().share_token).toMatch(/^[0-9a-f]{32}$/);
  });

  it("keeps a private party's id link (/e/<id>) free of its details", async () => {
    const alice = await ctx.createUser();
    const p = await privateParty(alice);
    const res = await get(`/e/${p.id}`);
    expect(res.statusCode).toBe(200);
    expect(res.body).toContain("A private party");
    expect(res.body).not.toContain("House party");
  });
});
