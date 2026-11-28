import { describe, expect, it } from "vitest";
import { loadConfig } from "../../src/config.js";
import { fillHalfHours } from "../../src/modules/insights/routes.js";
import { hostTier, includesPro } from "../../src/modules/insights/tier.js";

describe("insights tiers", () => {
  it("gives every host the full insights by default", () => {
    const config = loadConfig({ DATABASE_URL: "postgres://u:p@localhost/db", SUPABASE_URL: "https://x.supabase.co" });
    expect(config.HOST_INSIGHTS_PRO_FOR_EVERYONE).toBe(true);
    expect(hostTier("anyone")).toBe("free");
    expect(includesPro("free", true)).toBe(true);
  });

  it("keeps the deeper sections for pro hosts once the flag is off", () => {
    expect(includesPro("free", false)).toBe(false);
    expect(includesPro("pro", false)).toBe(true);
  });
});

describe("fillHalfHours", () => {
  const at = (h: number, m: number) => new Date(Date.UTC(2026, 10, 28, h, m));
  it("fills the quiet half hours between arrivals", () => {
    expect(fillHalfHours([{ at: at(21, 0), count: 2 }, { at: at(22, 30), count: 1 }])).toEqual([
      { at: at(21, 0), count: 2 },
      { at: at(21, 30), count: 0 },
      { at: at(22, 0), count: 0 },
      { at: at(22, 30), count: 1 },
    ]);
  });

  it("is empty with nobody checked in, and stops after a day", () => {
    expect(fillHalfHours([])).toEqual([]);
    expect(fillHalfHours([{ at: at(0, 0), count: 1 }, { at: new Date(at(0, 0).getTime() + 3 * 86400_000), count: 1 }])).toHaveLength(48);
  });
});
