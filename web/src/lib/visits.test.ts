import { describe, expect, it } from 'vitest';
import { VISIT_GAP_MS, Visits } from './visits.js';

function setup(signedIn = false) {
	const sent: boolean[] = [];
	let now = 1_700_000_000_000;
	const v = new Visits((s) => sent.push(s), () => signedIn, () => now);
	return { v, sent, tick: (ms: number) => (now += ms) };
}

describe('Visits', () => {
	it('counts the first time the page is on screen, once', () => {
		const { v, sent } = setup(true);
		v.visible();
		v.visible();
		expect(sent).toEqual([true]);
	});

	it('counts a return after a long break, not a quick tab switch', () => {
		const { v, sent, tick } = setup();
		v.visible();
		v.hidden();
		tick(5 * 60 * 1000);
		v.visible();
		expect(sent).toHaveLength(1);
		v.hidden();
		tick(VISIT_GAP_MS + 1);
		v.visible();
		expect(sent).toEqual([false, false]);
	});

	it('waits for a tab opened in the background to be looked at', () => {
		const { v, sent } = setup();
		v.hidden();
		expect(sent).toHaveLength(0);
		v.visible();
		expect(sent).toHaveLength(1);
	});

	it('never throws when sending fails', () => {
		const v = new Visits(() => {
			throw new Error('offline');
		}, () => false);
		expect(() => v.visible()).not.toThrow();
	});
});
