import { describe, expect, it } from 'vitest';
import { onRequestGet } from './start.js';

const challenge = 'E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM';
const start = (query) =>
	onRequestGet({
		request: new Request(`https://meetbry.com/auth/start?${new URLSearchParams(query)}`)
	});
const good = {
	provider: 'google',
	redirect_to: 'partynearme://auth-callback',
	code_challenge: challenge,
	code_challenge_method: 's256'
};

describe('auth/start', () => {
	it('passes a sign-in on to our Supabase project', () => {
		const response = start(good);
		expect(response.status).toBe(302);
		const to = new URL(response.headers.get('location'));
		expect(to.origin + to.pathname).toBe('https://vvkckzrhzgdrazhjitse.supabase.co/auth/v1/authorize');
		expect(Object.fromEntries(to.searchParams)).toEqual(good);
	});

	it('refuses anything else, so it never sends people to another site', () => {
		expect(start({ ...good, redirect_to: 'https://evil.example' }).status).toBe(400);
		expect(start({ ...good, provider: 'github' }).status).toBe(400);
		expect(start({ ...good, code_challenge: 'short' }).status).toBe(400);
		expect(start({ ...good, code_challenge_method: 'plain' }).status).toBe(400);
	});

	it('drops anything extra in the address', () => {
		const to = new URL(start({ ...good, scopes: 'everything' }).headers.get('location'));
		expect(to.searchParams.has('scopes')).toBe(false);
	});
});
