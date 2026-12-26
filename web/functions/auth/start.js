// Cloudflare Pages Function: meetbry.com/auth/start, where the iPhone app opens
// "Continue with Google".
//
// iOS asks before an app opens a sign-in page: "Meetbry" Wants to Use "<site>"
// to Sign In. The site is the first address the app opens. Opening Supabase
// directly showed our project's random supabase.co address, which looks like a
// scam; starting here shows meetbry.com instead. This page only passes the
// sign-in on to Supabase (a custom Supabase domain would do the same, but it's
// a paid add-on). Free: Pages Functions include 100,000 requests a day.
//
// Only known values go through, and always to our own Supabase project, so the
// address can't be used to send people anywhere else. Supabase still checks
// redirect_to against its Redirect URLs list.

const SUPABASE_AUTHORIZE = 'https://vvkckzrhzgdrazhjitse.supabase.co/auth/v1/authorize';
const PROVIDERS = new Set(['google', 'apple']);
const REDIRECTS = new Set(['partynearme://auth-callback']);
// PKCE challenge: SHA-256, base64url without padding (43 characters).
const CHALLENGE = /^[A-Za-z0-9_-]{43,128}$/;

export function onRequestGet({ request }) {
	const query = new URL(request.url).searchParams;
	const provider = query.get('provider') ?? '';
	const redirectTo = query.get('redirect_to') ?? '';
	const challenge = query.get('code_challenge') ?? '';
	const method = query.get('code_challenge_method') ?? '';
	if (!PROVIDERS.has(provider) || !REDIRECTS.has(redirectTo) || !CHALLENGE.test(challenge) || method !== 's256') {
		return new Response('This sign-in link is not valid. Go back to the app and try again.', {
			status: 400,
			headers: {
				'content-type': 'text/plain; charset=utf-8',
				'cache-control': 'no-store'
			}
		});
	}
	const target = new URL(SUPABASE_AUTHORIZE);
	target.searchParams.set('provider', provider);
	target.searchParams.set('redirect_to', redirectTo);
	target.searchParams.set('code_challenge', challenge);
	target.searchParams.set('code_challenge_method', method);
	return new Response(null, {
		status: 302,
		headers: { location: target.toString(), 'cache-control': 'no-store' }
	});
}
