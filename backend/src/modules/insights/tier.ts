/**
 * Host tiers for party insights. Every host is on "free" today; "pro" is kept
 * for later, when hosts of big parties may pay for the deeper sections (see
 * docs/host-insights.md). Until then HOST_INSIGHTS_PRO_FOR_EVERYONE (on by
 * default) gives every host the full insights, so gating them later is a
 * config change plus a tier lookup here, not a client release.
 */
export type HostTier = "free" | "pro";

/** The host's tier. No paid plans exist yet, so everyone is free. */
export function hostTier(hostId: string): HostTier {
  void hostId;
  return "free";
}

/** Whether this host's insights include the deeper ("pro") sections. */
export function includesPro(tier: HostTier, proForEveryone: boolean): boolean {
  return tier === "pro" || proForEveryone;
}
