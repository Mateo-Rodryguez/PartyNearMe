// Cloudflare Pages Function: meetbry.com/auth/google, where Google sends its answer
// to "Continue with Google" on the website, Android and iPhone.
//
// Google's account chooser says "Choose an account to continue to <site>", and the
// site is the address it sends the answer to. Going through Supabase's page showed
// our project's random supabase.co address, which looks like a scam (a custom
// Supabase domain fixes that, but it's a paid add-on). So the apps and the website
// ask Google for an ID token themselves, and Google posts it here (response_mode
// form_post, so the token is never in an address Google or anyone logs). This page
// only passes Google's answer on, in the fragment, to the one place that asked:
//   state "app.…" -> partynearme://auth-callback (the iPhone or Android app)
//   state "web.…" -> /auth/callback on this site
// The app or page then checks the state and swaps the token for a session with
// Supabase, using a nonce that never leaves it, so a token caught on the way is
// useless. Free: Pages Functions include 100,000 requests a day.

const STATE = /^(app|web)\.[A-Za-z0-9_-]{16,256}$/;
// Only Google's own fields go on, never anything else that is posted here.
const FIELDS = ['id_token', 'state', 'error', 'error_description'];

function invalid() {
	return new Response('This sign-in link is not valid. Go back to Meetbry and try again.', {
		status: 400,
		headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' }
	});
}

export async function onRequestPost({ request }) {
	let form;
	try {
		form = await request.formData();
	} catch {
		return invalid();
	}
	const state = form.get('state');
	if (typeof state !== 'string' || !STATE.test(state)) return invalid();
	const answer = new URLSearchParams();
	for (const name of FIELDS) {
		const value = form.get(name);
		if (typeof value === 'string' && value.length <= 8192) answer.set(name, value);
	}
	const target = state.startsWith('app.')
		? 'partynearme://auth-callback'
		: new URL('/auth/callback', request.url).toString();
	return new Response(null, {
		// 303: the app or page opens with a plain GET.
		status: 303,
		headers: {
			location: `${target}#${answer}`,
			'cache-control': 'no-store',
			'referrer-policy': 'no-referrer'
		}
	});
}

export function onRequestGet() {
	return invalid();
}
