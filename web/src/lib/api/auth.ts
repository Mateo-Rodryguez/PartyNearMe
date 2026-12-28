import { t as say } from '#lib/i18n/index.js';
import { config } from '#lib/config.js';

/** A signed-in user's tokens, as Supabase Auth hands them out. */
export interface Session {
	accessToken: string;
	refreshToken: string;
	/** Seconds since 1970. */
	expiresAt: number;
	userId: string;
	email?: string | null;
}

export class AuthError extends Error {
	constructor(
		readonly status: number,
		message: string
	) {
		super(message);
	}
}

const base = `${config.supabaseUrl}/auth/v1`;
const headers = { apikey: config.supabaseKey, 'content-type': 'application/json' };
const now = () => Math.floor(Date.now() / 1000);

interface TokenResponse {
	access_token: string;
	refresh_token: string;
	expires_in: number;
	expires_at?: number;
	user: { id: string; email?: string | null };
}

function toSession(t: TokenResponse): Session {
	return {
		accessToken: t.access_token,
		refreshToken: t.refresh_token,
		expiresAt: t.expires_at ?? now() + t.expires_in,
		userId: t.user.id,
		email: t.user.email
	};
}

/** Supabase uses a few error shapes over its versions; pick whichever message is there. */
export function authMessage(body: unknown): string {
	const obj = (body ?? {}) as Record<string, unknown>;
	const raw = ['msg', 'error_description', 'message', 'error']
		.map((key) => obj[key])
		.find((value): value is string => typeof value === 'string');
	if (!raw) return say('Sign-in failed');
	if (/invalid login credentials/i.test(raw)) return say('Wrong email or password');
	if (/email not confirmed/i.test(raw)) return say('Confirm your email first, using the link we sent you');
	if (/already registered|already been registered/i.test(raw)) return say('That email already has an account. Sign in instead.');
	if (/password should be at least/i.test(raw)) return say('Use at least 8 characters for your password');
	return raw;
}

async function post(path: string, body: unknown, init: RequestInit = {}): Promise<Record<string, unknown>> {
	const response = await fetch(`${base}${path}`, {
		method: 'POST',
		headers: { ...headers, ...(init.headers as Record<string, string>) },
		body: JSON.stringify(body)
	});
	const json = await response.json().catch(() => ({}));
	if (!response.ok) throw new AuthError(response.status, authMessage(json));
	return json;
}

export async function signIn(email: string, password: string): Promise<Session> {
	return toSession((await post('/token?grant_type=password', { email, password })) as unknown as TokenResponse);
}

/** Null when the project wants the email confirmed first. */
export async function signUp(email: string, password: string): Promise<Session | null> {
	const json = await post('/signup', { email, password });
	return 'access_token' in json ? toSession(json as unknown as TokenResponse) : null;
}

/**
 * Emails a 6-digit sign-in code, making the account if it's new: no password
 * to choose. The email template must include {{ .Token }} (docs/security.md).
 */
export async function sendCode(email: string): Promise<void> {
	await post('/otp', { email, create_user: true });
}

export async function verifyCode(email: string, code: string): Promise<Session> {
	return toSession((await post('/verify', { type: 'email', email, token: code })) as unknown as TokenResponse);
}

/** Supabase answers the same whether or not the address has an account. */
export async function recover(email: string): Promise<void> {
	await post(`/recover?redirect_to=${encodeURIComponent(config.resetPasswordPage)}`, { email });
}

/** Null when the refresh token is no longer valid. */
export async function refresh(refreshToken: string): Promise<Session | null> {
	try {
		return toSession((await post('/token?grant_type=refresh_token', { refresh_token: refreshToken })) as unknown as TokenResponse);
	} catch (e) {
		if (e instanceof AuthError && e.status >= 400 && e.status < 500) return null;
		throw e;
	}
}

export async function signOut(accessToken: string): Promise<void> {
	// Best effort: the local session is cleared either way.
	await fetch(`${base}/logout`, { method: 'POST', headers: { ...headers, authorization: `Bearer ${accessToken}` } }).catch(
		() => undefined
	);
}

const PROVIDERS_KEY = 'pnm.providers';

/**
 * The sign-in providers to draw straight away: last visit's list, or Google (always on)
 * on a first visit, so the buttons never pop in after the page has appeared.
 */
export function knownProviders(): string[] {
	try {
		const saved = JSON.parse(localStorage.getItem(PROVIDERS_KEY) ?? 'null') as unknown;
		if (Array.isArray(saved) && saved.every((name) => typeof name === 'string')) return saved;
	} catch {
		// No storage: use the default.
	}
	return ['google'];
}

/** The sign-in providers switched on in Supabase, such as "google"; remembered for next time. */
export async function providers(): Promise<string[]> {
	const response = await fetch(`${base}/settings`, { headers: { apikey: config.supabaseKey } });
	if (!response.ok) throw new Error(`Auth settings: ${response.status}`);
	const external = ((await response.json()) as { external?: Record<string, unknown> }).external ?? {};
	const list = Object.entries(external)
		.filter(([, on]) => on === true)
		.map(([name]) => name);
	try {
		localStorage.setItem(PROVIDERS_KEY, JSON.stringify(list));
	} catch {
		// Asked again next visit.
	}
	return list;
}

// Browser sign-in (Google) with PKCE: the verifier waits in sessionStorage while
// the page goes to Google and back to /auth/callback.

const VERIFIER_KEY = 'pnm.pkce';

function base64Url(bytes: Uint8Array): string {
	return btoa(String.fromCharCode(...bytes))
		.replaceAll('+', '-')
		.replaceAll('/', '_')
		.replace(/=+$/, '');
}

export async function authorizeUrl(provider: string, redirectTo: string): Promise<string> {
	const verifier = base64Url(crypto.getRandomValues(new Uint8Array(32)));
	const challenge = base64Url(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))));
	sessionStorage.setItem(VERIFIER_KEY, verifier);
	const url = new URL(`${base}/authorize`);
	url.searchParams.set('provider', provider);
	url.searchParams.set('redirect_to', redirectTo);
	url.searchParams.set('code_challenge', challenge);
	url.searchParams.set('code_challenge_method', 's256');
	return url.toString();
}

// Our own Google sign-in: Google's chooser names the address it answers to, and
// Supabase's is our random supabase.co one, which looks like a scam. So we ask
// Google for an ID token ourselves; it posts it to meetbry.com/auth/google
// (functions/auth/google.js), which passes it to /auth/callback. Only Google sees
// the nonce's hash; Supabase checks the token against the raw nonce kept here.

const GOOGLE_KEY = 'pnm.google';
const GOOGLE_RETURN = 'https://meetbry.com/auth/google';

/** True where our own Google sign-in works: Google only answers to meetbry.com. */
export function ownGoogleSignIn(origin = location.origin): boolean {
	return config.googleClientId !== null && origin === 'https://meetbry.com';
}

function hex(bytes: ArrayBuffer): string {
	return [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export async function googleSignInUrl(): Promise<string> {
	const random = () => base64Url(crypto.getRandomValues(new Uint8Array(32)));
	const nonce = random();
	const state = `web.${random()}`;
	sessionStorage.setItem(GOOGLE_KEY, JSON.stringify({ nonce, state }));
	const url = new URL('https://accounts.google.com/o/oauth2/v2/auth');
	url.searchParams.set('client_id', config.googleClientId ?? '');
	url.searchParams.set('redirect_uri', GOOGLE_RETURN);
	url.searchParams.set('response_type', 'id_token');
	url.searchParams.set('response_mode', 'form_post');
	url.searchParams.set('scope', 'openid email profile');
	url.searchParams.set('nonce', hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(nonce))));
	url.searchParams.set('state', state);
	return url.toString();
}

/** Reads where browser sign-in came back to and swaps the code (or Google's ID token) for a session. */
export async function finishBrowserSignIn(href: string): Promise<Session> {
	const url = new URL(href);
	const fragment = new URLSearchParams(url.hash.slice(1));
	const google = sessionStorage.getItem(GOOGLE_KEY);
	if (google !== null) {
		sessionStorage.removeItem(GOOGLE_KEY);
		const { nonce, state } = JSON.parse(google) as { nonce: string; state: string };
		const token = fragment.get('id_token');
		if (token && fragment.get('state') === state) {
			return toSession(
				(await post('/token?grant_type=id_token', { provider: 'google', id_token: token, nonce })) as unknown as TokenResponse
			);
		}
		if (token) throw new AuthError(400, say('Sign-in failed'));
	}
	const code = url.searchParams.get('code');
	const verifier = sessionStorage.getItem(VERIFIER_KEY);
	sessionStorage.removeItem(VERIFIER_KEY);
	if (!code || !verifier) {
		const error =
			url.searchParams.get('error_description') ??
			fragment.get('error_description') ??
			url.searchParams.get('error') ??
			fragment.get('error');
		throw new AuthError(400, error ?? 'Sign-in failed');
	}
	return toSession((await post('/token?grant_type=pkce', { auth_code: code, code_verifier: verifier })) as unknown as TokenResponse);
}
