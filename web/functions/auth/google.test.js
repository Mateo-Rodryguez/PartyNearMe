import { describe, expect, it } from 'vitest';
import { onRequestGet, onRequestPost } from './google.js';

const state = 'app.0123456789abcdef0123456789abcdef';
const post = (fields) =>
	onRequestPost({
		request: new Request('https://meetbry.com/auth/google', { method: 'POST', body: new URLSearchParams(fields) })
	});
const fragment = (response) => new URLSearchParams(new URL(response.headers.get('location')).hash.slice(1));

describe('auth/google', () => {
	it('passes Google’s token on to the app that asked', async () => {
		const response = await post({ id_token: 'tok', state, authuser: '0', prompt: 'none' });
		expect(response.status).toBe(303);
		expect(response.headers.get('location').startsWith('partynearme://auth-callback#')).toBe(true);
		expect(Object.fromEntries(fragment(response))).toEqual({ id_token: 'tok', state });
	});

	it('sends the website back to its own callback page', async () => {
		const response = await post({ id_token: 'tok', state: 'web.0123456789abcdef0123' });
		const to = new URL(response.headers.get('location'));
		expect(to.origin + to.pathname).toBe('https://meetbry.com/auth/callback');
		expect(fragment(response).get('id_token')).toBe('tok');
	});

	it('passes on Google’s errors, such as a closed chooser', async () => {
		const response = await post({ error: 'access_denied', state });
		expect(fragment(response).get('error')).toBe('access_denied');
	});

	it('refuses anything it did not send, so it never sends people elsewhere', async () => {
		expect((await post({ id_token: 'tok', state: 'https://evil.example' })).status).toBe(400);
		expect((await post({ id_token: 'tok' })).status).toBe(400);
		expect((await post({ id_token: 'tok', state: 'app.short' })).status).toBe(400);
		expect(onRequestGet().status).toBe(400);
	});
});
