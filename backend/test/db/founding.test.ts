import { describe, expect, it } from "vitest";
import { useDbApp } from "./context.js";

const ctx = useDbApp();

async function moderator() {
  const id = await ctx.createUser();
  await ctx.db`insert into public.moderators (user_id) values (${id})`;
  return id;
}

async function sendIdea(userId: string, body = "Let me filter parties by music") {
  const res = await ctx.as(userId, { method: "POST", url: "/feedback", payload: { kind: "idea", body, platform: "ios" } });
  expect(res.statusCode, res.body).toBe(204);
  const [row] = await ctx.db<{ id: string }[]>`select id from public.feedback where user_id = ${userId} order by created_at desc limit 1`;
  if (!row) throw new Error("feedback not saved");
  return row.id;
}

const mine = async (userId: string) => {
  const res = await ctx.as(userId, { method: "GET", url: "/feedback/mine" });
  expect(res.statusCode, res.body).toBe(200);
  return (res.json() as { items: { id: string; status: string; helpful: boolean; note: string | null }[] }).items;
};

const update = (modId: string, id: string, payload: Record<string, unknown>) =>
  ctx.as(modId, { method: "PATCH", url: `/moderation/feedback/${id}`, payload });

const outbox = (topic: string) => ctx.db<{ payload: Record<string, string> }[]>`select payload from public.outbox where topic = ${topic}`;

describe("feedback status", () => {
  it("lets people follow what happened to what they wrote, and only that", async () => {
    const alice = await ctx.createUser();
    const bob = await ctx.createUser();
    const id = await sendIdea(alice);
    await ctx.as(alice, { method: "POST", url: "/feedback", payload: { kind: "nps", score: 9, platform: "ios" } });
    await sendIdea(bob, "Bob's idea");

    const items = await mine(alice);
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({ id, status: "received", helpful: false, note: null });
    expect(await mine(bob)).toHaveLength(1);
  });

  it("lets moderators plan, ship and thank, and tells the sender once when it ships", async () => {
    const mod = await moderator();
    const alice = await ctx.createUser();
    const id = await sendIdea(alice);

    expect((await update(mod, id, { status: "planned", helpful: true, note: "Great idea, on it" })).statusCode).toBe(204);
    expect((await mine(alice))[0]).toMatchObject({ status: "planned", helpful: true, note: "Great idea, on it" });
    expect(await outbox("feedback.shipped")).toHaveLength(0);

    expect((await update(mod, id, { status: "shipped" })).statusCode).toBe(204);
    expect((await update(mod, id, { status: "shipped" })).statusCode).toBe(204);
    expect((await outbox("feedback.shipped")).map((r) => r.payload.feedback_id)).toEqual([id]);

    const res = await ctx.as(alice, { method: "GET", url: "/notifications" });
    const shipped = (res.json() as { notifications: { type: string; comment_text: string | null }[] }).notifications;
    expect(shipped).toEqual([expect.objectContaining({ type: "feedback_shipped", comment_text: "Let me filter parties by music" })]);

    expect((await update(mod, id, { note: null, helpful: false })).statusCode).toBe(204);
    expect((await mine(alice))[0]).toMatchObject({ status: "shipped", helpful: false, note: null });
  });

  it("is for moderators only", async () => {
    const alice = await ctx.createUser();
    const id = await sendIdea(alice);
    expect((await update(alice, id, { status: "shipped" })).statusCode).toBe(403);
    expect((await ctx.as(alice, { method: "GET", url: "/moderation/feedback" })).statusCode).toBe(403);
    expect((await ctx.as(alice, { method: "PUT", url: `/moderation/users/${alice}/founding` })).statusCode).toBe(403);
  });

  it("lists written feedback for moderators, newest first, by status", async () => {
    const mod = await moderator();
    const alice = await ctx.createUser();
    const first = await sendIdea(alice, "first");
    const second = await sendIdea(alice, "second");
    await update(mod, first, { status: "planned" });

    const all = await ctx.as(mod, { method: "GET", url: "/moderation/feedback" });
    const items = (all.json() as { items: { id: string; sender: { id: string } }[] }).items;
    expect(items.map((i) => i.id)).toEqual([second, first]);
    expect(items[0]?.sender.id).toBe(alice);

    const planned = await ctx.as(mod, { method: "GET", url: "/moderation/feedback?status=planned" });
    expect((planned.json() as { items: { id: string }[] }).items.map((i) => i.id)).toEqual([first]);
  });
});

describe("founding member badge", () => {
  it("is given by moderators, shown on the profile, and announced once", async () => {
    const mod = await moderator();
    const alice = await ctx.createUser();
    const bob = await ctx.createUser();

    expect((await ctx.as(mod, { method: "PUT", url: `/moderation/users/${alice}/founding` })).statusCode).toBe(204);
    expect((await ctx.as(mod, { method: "PUT", url: `/moderation/users/${alice}/founding` })).statusCode).toBe(204);
    expect((await outbox("founding.given")).map((r) => r.payload.user_id)).toEqual([alice]);

    expect((await ctx.as(bob, { method: "GET", url: `/users/${alice}` })).json()).toMatchObject({ founding_member: true });
    expect((await ctx.as(alice, { method: "GET", url: "/me" })).json()).toMatchObject({ founding_member: true });
    expect((await ctx.as(bob, { method: "GET", url: `/users/${bob}` })).json()).toMatchObject({ founding_member: false });

    const res = await ctx.as(alice, { method: "GET", url: "/notifications" });
    expect((res.json() as { notifications: { type: string }[] }).notifications.map((n) => n.type)).toEqual(["founding"]);

    expect((await ctx.as(mod, { method: "DELETE", url: `/moderation/users/${alice}/founding` })).statusCode).toBe(204);
    expect((await ctx.as(bob, { method: "GET", url: `/users/${alice}` })).json()).toMatchObject({ founding_member: false });
    const log = await ctx.db<{ action: string }[]>`select action from public.moderation_actions where target_id = ${alice} order by id`;
    expect(log.map((l) => l.action)).toEqual(["give_founding", "remove_founding"]);
  });

  it("can be given from a helpful message", async () => {
    const mod = await moderator();
    const alice = await ctx.createUser();
    const id = await sendIdea(alice);
    expect((await update(mod, id, { helpful: true, give_founding: true })).statusCode).toBe(204);
    expect((await ctx.as(alice, { method: "GET", url: "/me" })).json()).toMatchObject({ founding_member: true });
  });

  it("can't be given to yourself", async () => {
    const alice = await ctx.createUser();
    const res = await ctx.as(alice, { method: "PATCH", url: "/me", payload: { founding_member: true } });
    expect(res.statusCode).toBe(400);
    const cheat = ctx.db.begin(async (tx) => {
      await tx`select set_config('request.jwt.claim.sub', ${alice}, true), set_config('role', 'authenticated', true)`;
      return tx`update public.profiles set founding_member_at = now() where id = ${alice}`;
    });
    await expect(cheat).rejects.toThrow(/permission denied/);
  });
});
