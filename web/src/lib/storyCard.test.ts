import { describe, expect, it } from 'vitest';
import { wrap } from './storyCard.js';

// One unit per character, so widths are easy to reason about.
const ctx = { measureText: (text: string) => ({ width: text.length }) as TextMetrics };

describe('story card text', () => {
	it('wraps words onto lines that fit', () => {
		expect(wrap(ctx, 'Rooftop party at Sam’s', 12, 3)).toEqual(['Rooftop', 'party at', 'Sam’s']);
	});

	it('cuts what does not fit in the last line with an ellipsis', () => {
		const lines = wrap(ctx, 'one two three four five six seven', 9, 2);
		expect(lines).toHaveLength(2);
		expect(lines[1].endsWith('…')).toBe(true);
		expect(lines[1].length).toBeLessThanOrEqual(9);
	});
});
