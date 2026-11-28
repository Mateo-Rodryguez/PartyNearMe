import { describe, expect, it } from "vitest";
import type { Event } from "#lib/api/types.js";
import { canCheckIn, percent, versusAverage } from "./insights.js";

const start = Date.parse("2026-11-28T21:00:00Z");
const party = (over: Partial<Event> = {}): Event => ({
  id: "e",
  organiser: { id: "host", username: "host" },
  title: "Party",
  starts_at: new Date(start).toISOString(),
  lat: 0,
  lng: 0,
  status: "published",
  going_count: 1,
  interested_count: 0,
  my_rsvp: "going",
  created_at: new Date(start).toISOString(),
  ...over,
});

describe("insights helpers", () => {
  it("compares with the average in whole guests", () => {
    expect(versusAverage(12, 7)).toBe("+5 on your average");
    expect(versusAverage(5, 7.4)).toBe("2 below your average");
    expect(versusAverage(7, 7.2)).toBe("Same as your average");
    expect(versusAverage(7, null)).toBeNull();
    expect(percent(0.775)).toBe("78%");
  });

  it("offers I'm here only to guests going, while the party is on", () => {
    const min = 60 * 1000;
    expect(canCheckIn(party(), "me", start - 20 * min)).toBe(true);
    expect(canCheckIn(party(), "me", start - 40 * min)).toBe(false);
    expect(canCheckIn(party(), "me", start + 7 * 60 * min)).toBe(true);
    expect(canCheckIn(party(), "me", start + 9 * 60 * min)).toBe(false);
    expect(
      canCheckIn(
        party({ ends_at: new Date(start + 60 * min).toISOString() }),
        "me",
        start + 2 * 60 * min,
      ),
    ).toBe(false);
    expect(canCheckIn(party({ my_rsvp: "interested" }), "me", start)).toBe(
      false,
    );
    expect(canCheckIn(party({ checked_in_by_me: true }), "me", start)).toBe(
      false,
    );
    expect(canCheckIn(party(), "host", start)).toBe(false);
  });
});
