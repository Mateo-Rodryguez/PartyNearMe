import { describe, expect, it } from 'vitest';
import { directionsLinks, directionsUrl } from './directions.js';

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15';
const ANDROID = 'Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 Chrome/131.0 Mobile Safari/537.36';

describe('directions', () => {
	it('puts Apple Maps first on Apple devices and Google Maps first elsewhere', () => {
		expect(directionsLinks(51.5, -0.12, null, IPHONE).map((l) => l.app)).toEqual(['apple', 'google', 'waze']);
		expect(directionsLinks(51.5, -0.12, null, ANDROID).map((l) => l.app)).toEqual(['google', 'waze', 'apple']);
	});

	it('gives each app the destination', () => {
		expect(directionsUrl('google', 51.5, -0.12)).toBe('https://www.google.com/maps/dir/?api=1&destination=51.5%2C-0.12');
		expect(directionsUrl('waze', 51.5, -0.12)).toBe('https://waze.com/ul?ll=51.5%2C-0.12&navigate=yes');
		expect(directionsUrl('apple', 51.5, -0.12, 'The Barn')).toBe('https://maps.apple.com/?daddr=51.5%2C-0.12&q=The+Barn');
	});
});
