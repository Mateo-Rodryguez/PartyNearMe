import { analytics } from '#lib/analytics.js';
import { Store } from '#lib/store.js';

/**
 * The first-run walkthrough: four cards over the real app, each opening the page it
 * talks about and lighting up that tab. `key` is the name the step is counted under
 * (docs/analytics.md); never rename one. The phone apps have the same steps.
 */
export const STEPS = [
	{ key: 'map', page: '/nearby', tab: '/nearby' },
	{ key: 'rsvp', page: '/nearby', tab: '/nearby' },
	{ key: 'chat', page: '/chat', tab: '/chat' },
	{ key: 'share', page: '/feed', tab: '/new' }
] as const;

export type WalkthroughStep = (typeof STEPS)[number];

const KEY = 'pnm.walkthrough';

class Walkthrough extends Store {
	/** The card on show, as an index into STEPS, or null. */
	index: number | null = null;
	#replay = false;

	get step(): WalkthroughStep | null {
		return this.index === null ? null : STEPS[this.index];
	}

	/** True once it was finished or skipped in this browser. */
	get done(): boolean {
		try {
			return localStorage.getItem(KEY) === 'done';
		} catch {
			return true;
		}
	}

	/** Starts it: on the first visit after setting up, or again from Settings ([replay]). */
	start(replay: boolean) {
		this.#replay = replay;
		analytics.capture('walkthrough_shown', { replay });
		this.index = 0;
		this.changed();
	}

	next() {
		if (this.index === null) return;
		if (this.index + 1 < STEPS.length) {
			this.index++;
			this.changed();
		} else {
			analytics.capture('walkthrough_completed', { replay: this.#replay });
			this.#end();
		}
	}

	skip() {
		const step = this.step;
		if (!step || this.index === null) return;
		analytics.capture('walkthrough_skipped', { replay: this.#replay, step: step.key, step_number: this.index + 1 });
		this.#end();
	}

	#end() {
		this.index = null;
		try {
			localStorage.setItem(KEY, 'done');
		} catch {
			// Shown again next visit, which is fine.
		}
		this.changed();
	}
}

export const walkthrough = new Walkthrough();
