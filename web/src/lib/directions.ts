/**
 * Links that open a party's spot in a navigation app, for directions there.
 * Each one is a web address the app itself claims (universal links / app
 * links), so the app opens when it's installed and its website when it isn't.
 * No keys, nothing to pay for.
 */

export type MapsApp = 'apple' | 'google' | 'waze';

export interface DirectionsLink {
	app: MapsApp;
	name: string;
	url: string;
}

const NAMES: Record<MapsApp, string> = { apple: 'Apple Maps', google: 'Google Maps', waze: 'Waze' };

export function directionsUrl(app: MapsApp, lat: number, lng: number, label?: string | null): string {
	const at = `${lat},${lng}`;
	switch (app) {
		case 'apple': {
			const q = new URLSearchParams({ daddr: at });
			if (label) q.set('q', label);
			return `https://maps.apple.com/?${q}`;
		}
		case 'google':
			return `https://www.google.com/maps/dir/?${new URLSearchParams({ api: '1', destination: at })}`;
		case 'waze':
			return `https://waze.com/ul?${new URLSearchParams({ ll: at, navigate: 'yes' })}`;
	}
}

/** True on iPhone, iPad and Mac, where Apple Maps is built in. */
export function isApple(userAgent = typeof navigator === 'undefined' ? '' : navigator.userAgent): boolean {
	return /iPhone|iPad|iPod|Macintosh/.test(userAgent);
}

/** The apps to offer, the one most people on this device use first. */
export function directionsLinks(lat: number, lng: number, label?: string | null, userAgent?: string): DirectionsLink[] {
	const order: MapsApp[] = isApple(userAgent) ? ['apple', 'google', 'waze'] : ['google', 'waze', 'apple'];
	return order.map((app) => ({ app, name: NAMES[app], url: directionsUrl(app, lat, lng, label) }));
}
