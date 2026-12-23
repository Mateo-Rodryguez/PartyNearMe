import type { z } from "zod";
import { escapeHtml } from "../legal/pages.js";
import { sharePage, shorten, when } from "../web/share.js";
import type { inviteFlyer } from "./routes.js";

export type InviteFlyer = z.infer<typeof inviteFlyer>;

/** The flyer as a page: what link previews show, and a button to the party on the website. */
export function invitePage(f: InviteFlyer, url: string): string {
  const cancelled = f.status === "cancelled";
  const going = f.going_count === 1 ? "1 person going" : `${f.going_count} people going`;
  const details = [when(f.starts_at), f.is_private ? "Private party" : f.place?.venue_name].filter(Boolean).join(" · ");
  return sharePage({
    title: f.title,
    description: cancelled ? `Cancelled · ${details}` : `${details} · ${going} · Hosted by ${f.host.name}`,
    image: f.cover_url,
    url,
    appLink: url,
    action: f.is_private ? "See the party and ask to join" : "See the party and RSVP",
    body: `${cancelled ? `<span class="pill">Cancelled</span>` : ""}
<h1>${escapeHtml(f.title)}</h1>
<p>${escapeHtml(details)} (UK time)</p>
<p class="muted">Hosted by ${escapeHtml(f.host.name)} · ${escapeHtml(going)}</p>
${f.description ? `<p>${escapeHtml(shorten(f.description, 300))}</p>` : ""}
<p class="muted">${f.is_private ? "The host shares where it is with the guests they approve." : "Open it on Meetbry for directions."} Nobody's guest list is shown here.</p>`,
  });
}

export const inviteNotFoundPage = () =>
  sharePage({
    title: "This link isn't working any more",
    description: "The host may have turned it off. Ask them for a new one.",
    image: null,
    url: "",
    appLink: "https://meetbry.com",
    action: "Go to Meetbry",
    body: `<h1>This link isn't working any more</h1><p class="muted">The host may have turned it off, or the party was removed. Ask them for a new link.</p>`,
  });
