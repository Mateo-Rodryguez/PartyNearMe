import { config } from '#lib/config.js';

/**
 * Counts visits to the website: opening it, or coming back to the tab after
 * 30+ minutes away (docs/analytics.md, "Visits"). Each one adds 1 to a daily
 * count per platform on our server, and that is all that is sent: whether
 * someone is signed in, nothing else. No id, no page, no cookie, and nothing
 * stored in the browser, so it runs whatever "Share usage stats" says and
 * counts people who never sign in, which PostHog can't.
 */

/** The same gap that starts a new usage-stats session. */
export const VISIT_GAP_MS = 30 * 60 * 1000;

export class Visits {
	#counted = false;
	#hiddenAt: number | null = null;

	constructor(
		private send: (signedIn: boolean) => void,
		private signedIn: () => boolean,
		private now: () => number = Date.now
	) {}

	/** The page is on screen: the first time, or after a long break, is a visit. */
	visible() {
		const now = this.now();
		const away = this.#hiddenAt != null ? now - this.#hiddenAt : null;
		this.#hiddenAt = null;
		if (this.#counted && (away == null || away <= VISIT_GAP_MS)) return;
		this.#counted = true;
		try {
			this.send(this.signedIn());
		} catch {
			// A count is never worth an error.
		}
	}

	/** The tab went to the back or is closing. */
	hidden() {
		this.#hiddenAt ??= this.now();
	}
}

export function visitCounter(signedIn: () => boolean) {
	return new Visits(
		(signed_in) =>
			void fetch(`${config.apiBaseUrl}/visits`, {
				method: 'POST',
				body: JSON.stringify({ platform: 'web', signed_in }),
				headers: { 'content-type': 'application/json' },
				keepalive: true
			}).catch(() => undefined),
		signedIn
	);
}
