// Cloudflare Pages Function for party share links (meetbry.com/i/<token>).
//
// People get the website, which draws the party in the browser. Apps that
// fetch a link to draw its preview card (WhatsApp, iMessage, Instagram...)
// don't run scripts, so they get the API's plain page with the party's title,
// time and cover in its link-preview tags. That page shows only the flyer,
// like the website: never who is going or where it is (docs/security.md).
// Free: Pages Functions include 100,000 requests a day.

const API = 'https://partynearme-api.onrender.com';
const PREVIEW_BOTS =
	/\bbot\b|bot\/|crawler|spider|facebookexternalhit|facebookcatalog|whatsapp|telegram|slack|discord|skypeuripreview|linkedin|pinterest|embedly|iframely|vkshare|redditbot|google-pagerenderer|bitlybot|preview/i;

export async function onRequestGet({ request, params, env }) {
	const userAgent = request.headers.get('user-agent') ?? '';
	const token = String(params.token ?? '');
	if (PREVIEW_BOTS.test(userAgent) && /^[0-9a-f]{32}$/.test(token)) {
		try {
			const page = await fetch(`${API}/i/${token}`, { headers: { 'user-agent': userAgent }, cf: { cacheTtl: 60 } });
			if (page.ok || page.status === 404) return new Response(page.body, page);
		} catch {
			// The free server may be waking up: fall back to the website.
		}
	}
	return env.ASSETS.fetch(new URL('/200', request.url));
}
