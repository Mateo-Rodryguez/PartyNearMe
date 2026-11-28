import type { Event, GuestSource, RsvpTiming } from "#lib/api/types.js";

/** Words for the insights screen, the same in the apps (docs/host-insights.md). */
export const TIMING_LABEL: Record<RsvpTiming, string> = {
  over_3_weeks: "3+ weeks before",
  "1_3_weeks": "1–3 weeks before",
  "2_7_days": "2–7 days before",
  "1_2_days": "The day before",
  last_day: "On the day",
};

export const SOURCE_LABEL: Record<GuestSource, string> = {
  invite: "Invited in chat",
  for_you: "For you",
  nearby: "Parties near them",
  feed: "Home feed",
  profile: "Your profile",
  search: "Search",
  saved: "Their saved parties",
  other: "A shared link or elsewhere",
};

/** "78%". */
export const percent = (rate: number) => `${Math.round(rate * 100)}%`;

/** "+5 on your average", "2 below your average", or "Same as your average"; null with nothing to compare. */
export function versusAverage(
  value: number,
  average: number | null,
): string | null {
  if (average === null) return null;
  const diff = Math.round((value - average) * 10) / 10;
  if (Math.abs(diff) < 0.5) return "Same as your average";
  const n = Math.abs(Math.round(diff));
  return diff > 0 ? `+${n} on your average` : `${n} below your average`;
}

/** How long before the start guests can say "I'm here", and how long a party without an end lasts. */
const EARLY_MS = 30 * 60 * 1000;
const DEFAULT_LENGTH_MS = 8 * 60 * 60 * 1000;

/** Whether to offer "I'm here": going, not yet checked in, and the party is on. The server checks the distance. */
export function canCheckIn(
  event: Event,
  me: string | null,
  now = Date.now(),
): boolean {
  if (
    event.status !== "published" ||
    event.my_rsvp !== "going" ||
    event.checked_in_by_me ||
    event.organiser.id === me
  ) {
    return false;
  }
  const start = Date.parse(event.starts_at);
  const end = event.ends_at
    ? Date.parse(event.ends_at)
    : start + DEFAULT_LENGTH_MS;
  return now >= start - EARLY_MS && now <= end;
}
