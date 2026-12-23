// Opens every page of the built site in Chromium with a fake API and a signed-in
// session, fails on any console error, and saves screenshots (light and dark).
// Usage: npm run build && node scripts/smoke.mjs [screenshot dir]
import { createReadStream, existsSync, mkdirSync, readFileSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { extname, join } from 'node:path';

const require = createRequire(import.meta.url);
const playwright = require('playwright');
// SMOKE_BROWSER=webkit runs the same walk-through in Safari's engine, as on iPhone.
const engine = process.env.SMOKE_BROWSER ?? 'chromium';

const build = new URL('../build/', import.meta.url).pathname;
const out = process.argv[2] ?? 'screenshots';
mkdirSync(out, { recursive: true });

// Serves build/ the way Cloudflare Pages does with public/_redirects: files as
// they are, the landing page at /, and the app shell for everything else.
const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json', '.webmanifest': 'application/manifest+json' };
// The headers Cloudflare Pages sends on every page (public/_headers, the "/*" block), so a
// Content-Security-Policy that blocks something on the live site fails here too.
const siteHeaders = Object.fromEntries(
	readFileSync('public/_headers', 'utf8')
		.split(/\n(?=\S)/)
		.find((block) => block.startsWith('/*\n'))
		.split('\n')
		.slice(1)
		.filter((line) => line.trim() && !line.trim().startsWith('#'))
		.map((line) => line.trim().split(/:\s*(.*)/s).slice(0, 2))
);
const server = createServer((req, res) => {
	const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
	let file = join(build, path === '/' ? 'index.html' : path);
	if (!existsSync(file) || statSync(file).isDirectory()) file = join(build, '200.html');
	res.writeHead(200, { ...siteHeaders, 'content-type': types[extname(file)] ?? 'application/octet-stream' });
	createReadStream(file).pipe(res);
});
await new Promise((resolve) => server.listen(0, resolve));
const site = `http://localhost:${server.address().port}`;

// Fixtures: a tiny world with one person, one party and one post.
const me = { id: '11111111-1111-4111-8111-111111111111', username: 'mateo', display_name: 'Mateo' };
const ana = { id: '22222222-2222-4222-8222-222222222222', username: 'ana', display_name: 'Ana' };
const photo = (color) =>
	`data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="640" height="800"><rect width="100%" height="100%" fill="${color}"/></svg>`)}`;
const soon = new Date(Date.now() + 3 * 3600_000).toISOString();
const party = {
	id: '33333333-3333-4333-8333-333333333333', organiser: ana, title: 'Rooftop Sunset Session', description: 'House music on the roof until late.\nBring friends.',
	starts_at: soon, venue_name: 'Skyline Bar', lat: 51.5, lng: -0.12, cover_url: photo('#7c3aed'), status: 'published', going_count: 42, interested_count: 12,
	my_rsvp: null, saved_by_me: false, friends_going: [ana], friends_going_count: 3, created_at: soon, distance_m: 1240
};
const post = {
	id: '44444444-4444-4444-8444-444444444444', author: ana, event_id: party.id, event_title: party.title, caption: 'What a night 🌇', status: 'visible',
	like_count: 17, comment_count: 1, liked_by_me: false, saved_by_me: false, tags: [me], created_at: new Date(Date.now() - 2 * 3600_000).toISOString(),
	media: [{ position: 0, url: photo('#ff3d7f'), thumbnails: { '640': photo('#ff3d7f') }, width: 640, height: 800, blurhash: 'LEHV6nWB2yk8pyo0adR*.7kCMdnj' }, { position: 1, url: photo('#ff8a3d'), thumbnails: {}, width: 640, height: 800 }]
};
const token = '0123456789abcdef0123456789abcdef';
const flyer = {
	title: 'House party', description: null, starts_at: soon, ends_at: null, status: 'published', is_private: true, cover_url: photo('#7c3aed'),
	interest_id: null, ticket_url: null, host: { name: 'Ana', avatar_url: null }, area: { lat: 51.5, lng: -0.12 }, place: null, going_count: 12
};
// A public party's link also shows where it is, for directions without an account.
const publicToken = 'a'.repeat(32);
const publicFlyer = { ...flyer, title: 'Rooftop Sunset Session', is_private: false, place: { venue_name: 'Skyline Bar', lat: 51.5, lng: -0.12 } };
const hosted = { ...party, id: '88888888-8888-4888-8888-888888888888', organiser: me, is_private: true, share_token: token };
const routes = [
	// Before /feed, which would match these too.
	[/\/feedback\/mine$/, { items: [
		{ id: 'f1', kind: 'idea', body: 'Let me filter parties by music', status: 'shipped', helpful: true, note: 'Added this week, thank you!', created_at: soon },
		{ id: 'f2', kind: 'problem', body: 'The map was slow on my old phone', status: 'planned', helpful: false, note: null, created_at: soon },
		{ id: 'f3', kind: 'love', body: 'Love the party chats', status: 'received', helpful: false, note: null, created_at: soon }
	] }],
	[/\/moderation\/feedback\/[^/]+$/, null],
	[/\/moderation\/feedback$/, { items: [
		{ id: 'f1', kind: 'idea', body: 'Let me filter parties by music', status: 'received', helpful: false, note: null, created_at: soon, platform: 'ios', app_version: '1.0', screen: 'feedback', sender: { ...ana, founding_member: false } }
	] }],
	[/^\/public\/invites\/a{32}$/, publicFlyer],
	[/^\/public\/invites\//, flyer],
	[/^\/invites\//, { event_id: party.id }],
	[/\/events\/8{8}-8{4}-4888-8888-8{12}\/share-link$/, { share_token: 'fedcba9876543210fedcba9876543210' }],
	[/\/events\/8{8}-8{4}-4888-8888-8{12}$/, hosted],
	[/\/posts\/77777777-7777-4777-8777-777777777777$/, { ...post, id: '77777777-7777-4777-8777-777777777777', author: me, tags: [] }],
	[/\/feed/, { posts: [post, { ...post, id: '55555555-5555-4555-8555-555555555555', caption: 'Second one', media: [post.media[1]] }], next_cursor: null }],
	[/\/events\/for-you/, {
		events: [
			{ ...party, reason: { kind: 'friends_going', text: '2 people you follow are going' } },
			{ ...party, id: '66666666-6666-4666-8666-666666666666', title: 'Warehouse Techno', cover_url: null, friends_going: [], reason: { kind: 'interest', text: 'Because you like Music' } }
		],
		serve_id: '77777777-7777-4777-8777-777777777777'
	}],
	[/\/events\/nearby/, { events: [party, { ...party, id: '66666666-6666-4666-8666-666666666666', title: 'Warehouse Techno', cover_url: null, my_rsvp: 'going', friends_going: [] }], next_cursor: null }],
	[/\/events\/[^/]+\/posts/, { posts: [post], next_cursor: null }],
	[/\/events\/[^/]+\/rsvp/, { ...party, my_rsvp: 'going', going_count: 43 }],
	[/\/events\/[^/]+\/guests$/, { requested: [ana], going: [{ ...me, checked_in: false }] }],
	[/\/events\/[^/]+\/insights$/, {
		tier: 'free', pro_included: true, started: true,
		summary: { seen_by: 180, opened_by: 64, saves: 9, shares: 5, link_opens: 31, invites_sent: 12, going: 42, interested: 15, requested: 1, checked_in: 31, show_up_rate: 0.738 },
		pro: {
			rsvp_timing: [{ bucket: 'over_3_weeks', going: 2 }, { bucket: '1_3_weeks', going: 9 }, { bucket: '2_7_days', going: 14 }, { bucket: '1_2_days', going: 8 }, { bucket: 'last_day', going: 9 }],
			arrivals: [0, 1, 2, 3].map((i) => ({ at: new Date(Date.UTC(2026, 10, 28, 21, 30 * i)).toISOString(), count: [4, 12, 9, 6][i] })),
			peak_arrival: new Date(Date.UTC(2026, 10, 28, 21, 30)).toISOString(),
			sources: [{ source: 'invite', guests: 14 }, { source: 'for_you', guests: 12 }, { source: 'nearby', guests: 9 }, { source: 'other', guests: 7 }],
			repeat_guests: 11,
			previous: { events: [{ id: '66666666-6666-4666-8666-666666666666', title: 'Warehouse Techno', starts_at: soon, going: 30, checked_in: 22, opened_by: 50 }], avg_going: 30, avg_checked_in: 22, avg_opened_by: 50 }
		}
	}],
	[/^\/events$/, { ...party, organiser: me }],
	[/\/events\/[^/]+$/, party],
	[/\/posts\/[^/]+\/comments/, { comments: [{ id: 'c1', post_id: post.id, author: me, body: 'See you there!', can_delete: true, created_at: soon }], next_cursor: null }],
	[/\/posts\/[^/]+$/, post],
	[/\/users\/[^/]+\/(followers|following)$/, { users: [{ ...ana, is_following: true }, { ...me, is_following: false }], next_cursor: null }],
	[/\/events\/[^/]+\/invites$/, { sent: 1, skipped: 0 }],
	[/\/posts\/[^/]+\/tags$/, { ...post, author: me, tags: [ana] }],
	[/\/moderation\/queue$/, { items: [
		{ target_type: 'post', target_id: post.id, report_count: 2, reasons: ['spam', 'spam'], first_reported_at: soon, preview: { title: 'Post by @ana', body: 'What a night', image_url: photo('#ff3d7f'), status: 'visible', user_id: ana.id } },
		{ target_type: 'comment', target_id: 'c9', report_count: 1, reasons: ['harassment'], first_reported_at: soon, preview: null }
	] }],
	[/\/moderation\/actions$/, null],
	[/\/moderation\/visits$/, {
		total: 1234, since: '2026-11-29',
		by_platform: [{ platform: 'web', visits: 900, signed_in: 400 }, { platform: 'android', visits: 200, signed_in: 190 }, { platform: 'ios', visits: 134, signed_in: 120 }],
		by_day: [{ day: '2026-11-29', platform: 'web', visits: 40, signed_in: 12 }, { day: '2026-11-29', platform: 'ios', visits: 6, signed_in: 6 }]
	}],
	[/^\/visits$/, null],
	[/\/moderation\/recommendation-stats/, {
		by_day: [
			{ day: '2026-11-08', surface: 'for_you_parties', users: 12, impressions: 180, opens: 31, rsvps: 9, likes: 0 },
			{ day: '2026-11-08', surface: 'nearby', users: 5, impressions: 70, opens: 8, rsvps: 2, likes: 0 }
		],
		by_reason: [{ reason: 'friends_going', impressions: 60, opens: 15, rsvps: 6, likes: 0 }],
		by_position: [{ positions: '1-3', impressions: 90, opens: 22, rsvps: 7, likes: 0 }]
	}],
	[/\/users\/search/, { users: [{ ...ana, is_following: true }] }],
	[/\/users\/[^/]+\/posts/, { posts: [post, post].map((p, i) => ({ ...p, id: `${p.id.slice(0, -1)}${i}` })), next_cursor: null }],
	[/\/users\/[^/]+$/, { ...ana, bio: 'Out every weekend', relationship_status: 'single', founding_member: true, parties: 9, followers: 120, following: 80, is_following: false }],
	[/\/me\/events/, [party]],
	[/\/me\/saved\/posts/, { posts: [post], next_cursor: null }],
	[/\/me\/saved\/events/, { events: [party] }],
	[/\/me\/settings/, { messages_from: 'everyone', push_messages: true, push_rsvps: true, push_reminders: true, push_comments: true }],
	[/\/me\/blocks/, { users: [] }],
	[/^\/me$/, { ...me, is_moderator: true, bio: 'Hi', created_at: soon, interest_ids: [1] }],
	[/\/notifications\/unread/, { unread_count: 3 }],
	[/\/notifications\/seen/, null],
	[/\/notifications$/, { unread_count: 1, notifications: [
		{ id: 'n1', type: 'like', actor: ana, post_id: post.id, post_thumbnail_url: photo('#ff3d7f'), created_at: soon, unread: true },
		{ id: 'n2', type: 'comment', actor: ana, post_id: post.id, comment_text: 'Amazing!', created_at: soon },
		{ id: 'n3', type: 'reminder', event_id: party.id, event_title: party.title, event_cover_url: party.cover_url, created_at: soon },
		{ id: 'n4', type: 'feedback_shipped', comment_text: 'Let me filter parties by music', created_at: soon },
		{ id: 'n5', type: 'founding', created_at: soon }
	] }],
	[/\/uploads$/, { upload_id: 'u1', upload_url: 'https://630c8ac9872f11e09ffed9fe3cb05b0c.r2.cloudflarestorage.com/partynearme-media/uploads/x.jpg', headers: { 'content-type': 'image/jpeg' } }],
	[/\/partynearme-media\//, null],
	[/^\/posts$/, post],
	[/\/conversations\/unread/, { unread_count: 2 }],
	[/\/conversations\/[^/]+\/messages/, { has_more: false, messages: [
		{ id: '3', conversation_id: 'chat1', sender_id: me.id, body: 'On my way!', created_at: soon },
		{ id: '2', conversation_id: 'chat1', sender_id: ana.id, body: 'Come to this', created_at: soon, event_id: party.id },
		{ id: '1', conversation_id: 'chat1', sender_id: ana.id, body: 'Hey! Are you coming tonight?', created_at: soon }
	] }],
	[/\/conversations\/[^/]+\/read/, null],
	[/\/conversations\/[^/]+$/, { id: 'chat1', other: ana, unread_count: 0 }],
	[/\/conversations$/, { next_cursor: null, conversations: [
		{ id: 'chat1', other: ana, unread_count: 1, last_message: { id: '2', conversation_id: 'chat1', sender_id: ana.id, body: 'Hey! Are you coming tonight?', created_at: soon }, last_message_at: soon },
		{ id: 'chat2', party: { id: party.id, title: party.title, cover_url: party.cover_url }, members: [ana, me], unread_count: 0, last_message: { id: '9', conversation_id: 'chat2', sender_id: me.id, body: 'See you all there', created_at: soon }, last_message_at: soon }
	] }],
	[/\/me\/interests/, { ...me, created_at: soon, interest_ids: [1] }],
	[/\/feedback$/, null],
	[/\/interests/, [{ id: 1, slug: 'house', name: 'House' }, { id: 2, slug: 'techno', name: 'Techno' }]],
	[/\/interactions|\/like|\/save|\/follow|\/approve|\/cover|\/check-in$/, null]
];

// A brand-new account has no username until setup saves one.
let newAccount = false;

const browser = await playwright[engine].launch();
const errors = [];
const events = [];
// Two passes in English (dark and light), then one in Spanish: a phone set to Spanish (Ecuador).
for (const scheme of ['dark', 'light', 'spanish']) {
	const spanish = scheme === 'spanish';
	const context = await browser.newContext({
		viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: engine !== 'firefox', hasTouch: true, colorScheme: spanish ? 'dark' : scheme, locale: spanish ? 'es-EC' : 'en-GB',
		geolocation: { latitude: 51.5, longitude: -0.12 }, permissions: ['geolocation']
	});
	const calls = new Map();
	await context.route(/onrender\.com|supabase\.co|r2\.cloudflarestorage\.com/, (original) => {
		// WebKit checks CORS on faked responses (Chromium doesn't), so answer like the real API does.
		// (A '*' doesn't cover Authorization, so the asked-for headers are echoed back.)
		const asked = original.request().headers()['access-control-request-headers'];
		const cors = { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'GET, POST, PATCH, PUT, DELETE', ...(asked ? { 'access-control-allow-headers': asked } : {}) };
		const route = { request: () => original.request(), fulfill: (r) => original.fulfill({ ...r, headers: { ...cors, ...r.headers } }) };
		if (original.request().method() === 'OPTIONS') return route.fulfill({ status: 204 });
		const url = route.request().url();
		// A page that keeps fetching the same thing is stuck in a loop.
		const key = `${route.request().method()} ${new URL(url).pathname}`;
		calls.set(key, (calls.get(key) ?? 0) + 1);
		if (calls.get(key) === 8) errors.push(`${scheme}: ${key} was requested 8 times`);
		if (url.includes('supabase.co/auth/v1/token')) {
			return route.fulfill({ json: { access_token: 't', refresh_token: 'r', expires_in: 3600, user: { id: me.id, email: 'mateo@example.com' } } });
		}
		// Slow on purpose: sign-in must not wait for it to show Continue with Google.
		if (url.includes('supabase.co/auth/v1/settings'))
			return new Promise((done) => setTimeout(done, 1500)).then(() => route.fulfill({ json: { external: { google: true, email: true } } }));
		if (route.request().method() === 'POST' && /\/messages$/.test(url)) {
			const { body } = route.request().postDataJSON();
			return route.fulfill({ json: { id: '5', conversation_id: 'chat1', sender_id: me.id, body, created_at: new Date().toISOString() } });
		}
		if (newAccount && new URL(url).pathname === '/me') {
			if (route.request().method() === 'PATCH') newAccount = false;
			else return route.fulfill({ json: { id: me.id, username: null, display_name: null, created_at: soon, interest_ids: [] } });
		}
		const match = routes.find(([pattern]) => pattern.test(new URL(url).pathname));
		if (!match) return route.fulfill({ status: 404, json: { message: `No fixture for ${url}` } });
		return match[1] === null ? route.fulfill({ status: 204 }) : route.fulfill({ json: match[1] });
	});
	// Live chat: a fake Realtime socket that delivers one new message after joining.
	await context.routeWebSocket(/realtime\/v1\/websocket/, (ws) => {
		ws.onMessage((text) => {
			const frame = JSON.parse(String(text));
			if (frame.event !== 'phx_join' || !frame.topic.endsWith('chat1')) return;
			const record = { id: 4, conversation_id: 'chat1', sender_id: ana.id, body: 'Live message arrived', created_at: '2026-11-08 21:00:00+00' };
			setTimeout(() => ws.send(JSON.stringify({ topic: frame.topic, event: 'postgres_changes', payload: { data: { type: 'INSERT', record } } })), 200);
		});
	});
	// Usage stats: kept to check what was sent, never forwarded.
	await context.route(/eu\.i\.posthog\.com/, (route) => {
		const body = JSON.parse(route.request().postData() ?? '{}');
		events.push(...(body.batch ?? []));
		return route.fulfill({ json: { status: 1 } });
	});
	// The map's style: a plain background, so no tiles are fetched.
	await context.route(/tiles\.openfreemap\.org/, (route) =>
		route.fulfill({ json: { version: 8, sources: {}, layers: [{ id: 'bg', type: 'background', paint: { 'background-color': '#2a2633' } }] } })
	);
	// Place search on the party map.
	await context.route(/photon\.komoot\.io/, (route) =>
		route.fulfill({
			json: {
				features: [
					{ geometry: { coordinates: [-0.0759, 51.5246] }, properties: { osm_type: 'N', osm_id: 7, name: 'Shoreditch Rooftop', street: 'Great Eastern Street', city: 'London', country: 'United Kingdom' } }
				]
			}
		})
	);
	// Only the English run goes through the first-run walkthrough; the Spanish run checks other pages.
	if (spanish) await context.addInitScript(() => localStorage.setItem('pnm.walkthrough', 'done'));
	const page = await context.newPage();
	// WebKit reports a request cut short by leaving the page (an analytics flush, a page still
	// loading) as failing "due to access control checks". Each page's content is checked, so
	// those are noise here; any other error still fails the run.
	const leftPage = (text) => engine === 'webkit' && /due to access control checks/.test(text);
	page.on('console', (m) => m.type() === 'error' && !leftPage(m.text()) && errors.push(`${scheme} ${page.url()}: ${m.text()}`));
	page.on('pageerror', (e) => !leftPage(e.message) && errors.push(`${scheme} ${page.url()}: ${e.message}`));

	// Leaving a page sends its usage stats; Playwright's own navigation doesn't show that request.
	const leave = () => page.evaluate(() => dispatchEvent(new Event('pagehide'))).catch(() => undefined);
	const shot = async (name, path, waitFor) => {
		calls.clear(); // Counts are per page load.
		await leave();
		await page.goto(site + path);
		await page.getByText(waitFor).first().waitFor({ timeout: 10_000 }).catch(async (e) => { await page.screenshot({ path: `${out}/FAILED-${name}.png` }); throw e; });
		await page.waitForTimeout(300);
		await page.screenshot({ path: `${out}/${name}-${scheme}.png` });
	};
	// The tab bar stays pinned to the bottom of the screen while the page scrolls (it
	// once scrolled away with the page on iPhone).
	const tabBarStaysPut = async (name) => {
		await page.evaluate(() => window.scrollBy(0, 600));
		await page.waitForTimeout(300);
		const where = await page.evaluate(() => {
			const nav = document.querySelector('nav[aria-label="Main"]')?.getBoundingClientRect();
			return { header: Math.round(document.querySelector('main header')?.getBoundingClientRect().top ?? -1), bottom: nav ? Math.round(nav.bottom) : null, height: innerHeight, scrollY: Math.round(scrollY), page: document.documentElement.scrollHeight, width: document.documentElement.scrollWidth };
		});
		if (where.header !== 0) errors.push(`${scheme} ${name}: page header scrolled off the top ${JSON.stringify(where)}`);
		if (where.bottom !== where.height) errors.push(`${scheme} ${name}: tab bar not at the bottom of the screen ${JSON.stringify(where)}`);
		await page.screenshot({ path: `${out}/${name}-scrolled-${scheme}.png` });
		await page.evaluate(() => window.scrollTo(0, 0));
	};
	if (spanish) {
		// The whole site follows the browser's language, and Settings can switch it.
		await shot('landing', '/', 'Crear una cuenta');
		await shot('signin', '/signin', 'Continuar con Google');
		await page.getByPlaceholder('Correo electrónico').fill('mateo@example.com');
		await page.getByPlaceholder('Contraseña').fill('a-long-password');
		await page.getByRole('button', { name: 'Iniciar sesión', exact: true }).click();
		await page.getByText('What a night').first().waitFor();
		await page.getByRole('link', { name: 'Fiestas' }).first().waitFor();
		await page.screenshot({ path: `${out}/feed-${scheme}.png` });
		await shot('nearby', '/nearby', 'Fiestas cerca de ti');
		await page.getByText('a 1,2 km').first().waitFor();
		await shot('post', `/p/${post.id}`, 'Publicación');
		await shot('feedback', '/feedback', 'Mateo, el fundador, lee cada mensaje');
		await shot('profile', `/u/${ana.id}`, 'Miembro fundador');
		await shot('settings', '/settings', 'Quién puede escribirte');
		await shot('safety', '/safety', 'Bloquear corta todos los lazos');
		await shot('host-guide', '/hosts', 'Consigue invitados para tu fiesta');
		await page.goto(`${site}/settings`);
		await page.getByText('Igual que el dispositivo (Español)').waitFor({ state: 'attached' });
		if ((await page.evaluate(() => document.documentElement.lang)) !== 'es') errors.push('spanish: <html lang> is not es');
		await Promise.all([page.waitForEvent('load'), page.getByRole('combobox').selectOption('en')]);
		await page.getByText('Who can message you').waitFor();
		await context.close();
		continue;
	}
	await shot('landing', '/', 'Meetbry');
	// A share link opened without an account: the flyer only, never who's going or where.
	await shot('share-link', `/i/${token}`, 'Ask to join');
	if (await page.getByText('Get directions').count()) errors.push(`${scheme}: a private party's link offers directions`);
	// The safety page, open to everyone and linked from share links and Settings.
	await shot('safety', '/safety', 'Blocking cuts every tie');
	await shot('share-link-public', `/i/${publicToken}`, 'Skyline Bar');
	await page.getByRole('button', { name: 'Get directions' }).click();
	await page.getByRole('link', { name: /Apple Maps/ }).waitFor();
	await page.screenshot({ path: `${out}/share-link-directions-${scheme}.png` });
	await page.getByRole('button', { name: 'Cancel' }).click();
	// Continue with Google is there from the first frame, not popped in once the server answers.
	await page.goto(`${site}/signin`);
	await page
		.getByText('Continue with Google')
		.waitFor({ timeout: 700 })
		.catch(() => errors.push(`${scheme}: Continue with Google appeared late on sign in`));
	await shot('signin', '/signin', 'Continue with Google');

	// Signing in with email; a new account goes through setup first.
	newAccount = true;
	await page.getByPlaceholder('Email').fill('mateo@example.com');
	await page.getByPlaceholder('Password').fill('a-long-password');
	await page.getByRole('button', { name: 'Sign in', exact: true }).click();
	await page.getByText('Pick a username').waitFor();
	await page.screenshot({ path: `${out}/setup-username-${scheme}.png` });
	await page.getByLabel('Username').fill('New Name!');
	await page.getByRole('button', { name: 'Continue' }).click();
	await page.getByText('What are you into?').waitFor();
	await page.getByRole('button', { name: 'House' }).click();
	await page.screenshot({ path: `${out}/setup-interests-${scheme}.png` });
	await page.getByRole('button', { name: 'Continue' }).click();
	await page.getByRole('radio', { name: 'A friend told me' }).click();
	await page.getByRole('button', { name: 'Continue' }).click();
	await page.getByText('Find parties near you').waitFor();
	await page.screenshot({ path: `${out}/setup-location-${scheme}.png` });
	await page.getByRole('button', { name: 'Not now' }).click();
	// The first-run walkthrough: four cards, each on the page it talks about, ending on Home.
	await page.getByText('1 of 4').waitFor();
	await page.waitForURL(/\/nearby$/);
	await page.waitForTimeout(500); // Lets the card finish sliding in.
	await page.screenshot({ path: `${out}/walkthrough-${scheme}.png` });
	for (let i = 0; i < 3; i++) await page.getByRole('button', { name: 'Next', exact: true }).click();
	await page.waitForURL(/\/feed$/);
	await page.getByRole('button', { name: "Let's go" }).click();
	await page.getByRole('dialog').waitFor({ state: 'detached' });
	await page.getByText('What a night').first().waitFor();

	// Someone who knows the app gets asked if they'd recommend it.
	await page.evaluate(() => localStorage.setItem('pnm.activity', JSON.stringify({ firstDay: 1, lastDay: 1, days: 5, askedDay: 0 })));
	await shot('feed', '/feed', 'What a night');
	await page.getByText('Happening near you').waitFor();
	await page.getByRole('radio', { name: '9' }).click();
	await page.getByPlaceholder('What do you love most? (optional)').fill('The party map');
	await page.screenshot({ path: `${out}/recommend-${scheme}.png` });
	await page.getByRole('button', { name: 'Send', exact: true }).click();
	await page.getByText('Thank you! Tell a friend tonight').waitFor();
	await Promise.all([page.waitForResponse(/\/like$/), page.getByRole('button', { name: 'Like' }).first().click()]);
	await page.getByText('18 likes').waitFor();
	await shot('nearby', '/nearby', 'Rooftop Sunset Session');
	await tabBarStaysPut('nearby');
	await shot('party', `/e/${party.id}`, 'House music on the roof');
	// Going / Interested stay in reach just above the tab bar, from the top of the party page to the end.
	const rsvpBar = () =>
		page.evaluate(() => ({
			rsvp: Math.round(document.querySelector('[aria-label="Your RSVP"]')?.getBoundingClientRect().bottom ?? -1),
			tabBar: Math.round(document.querySelector('nav[aria-label="Main"]')?.getBoundingClientRect().top ?? -1)
		}));
	const atTop = await rsvpBar();
	if (atTop.rsvp !== atTop.tabBar) errors.push(`${scheme}: RSVP buttons not pinned above the tab bar ${JSON.stringify(atTop)}`);
	await page.evaluate(() => window.scrollBy(0, 2000));
	await page.waitForTimeout(300);
	const atEnd = await rsvpBar();
	if (atEnd.rsvp > atEnd.tabBar || atEnd.rsvp < atEnd.tabBar - 60) errors.push(`${scheme}: RSVP buttons out of reach at the end of the party page ${JSON.stringify(atEnd)}`);
	await page.screenshot({ path: `${out}/party-scrolled-${scheme}.png` });
	await page.evaluate(() => window.scrollTo(0, 0));
	// Directions: the person picks their own maps app.
	await page.getByRole('button', { name: 'Get directions' }).click();
	await page.getByRole('link', { name: /Google Maps/ }).waitFor();
	await page.getByRole('link', { name: /Waze/ }).waitFor();
	await page.screenshot({ path: `${out}/party-directions-${scheme}.png` });
	await page.getByRole('button', { name: 'Cancel' }).click();
	await page.getByRole('button', { name: 'Going' }).click();
	await page.getByText('43 people going').waitFor();
	await page.getByRole('link', { name: 'Invite friends' }).click();
	await page.getByRole('button', { name: /Ana/ }).click();
	await page.getByRole('button', { name: 'Send invites (1)' }).waitFor();
	await page.waitForTimeout(300); // The button fades in as it's enabled.
	await page.screenshot({ path: `${out}/invite-${scheme}.png` });
	await page.getByRole('button', { name: 'Send invites (1)' }).click();
	await page.getByText('Invite sent').waitFor();
	// Signed in, a share link goes straight to the party.
	await shot('invite-signed-in', `/i/${token}`, 'House music on the roof');
	// The host's invite link card, with its QR code for the door.
	await shot('host-party', `/e/${hosted.id}`, 'Invite link');
	await page.getByRole('button', { name: 'QR code for the door' }).click();
	await page.getByAltText(`QR code for ${hosted.title}`).waitFor({ timeout: 10_000 });
	await page.screenshot({ path: `${out}/host-party-qr-${scheme}.png` });
	// The story picture is drawn in the browser and previewed before sharing.
	await page.getByRole('button', { name: 'Story picture' }).click();
	await page.getByAltText(`Story picture for ${hosted.title}`).waitFor({ timeout: 10_000 });
	await page.screenshot({ path: `${out}/host-story-${scheme}.png` });
	await page.getByRole('button', { name: 'Done' }).click();
	// The printable poster with the big QR code, and the guide for hosts.
	await shot('host-poster', `/e/${hosted.id}/poster`, 'Scan to ask to join');
	await page.getByAltText(`QR code for ${hosted.title}`).waitFor();
	// On paper it's exactly one A4 page (297mm is 1123 CSS pixels).
	await page.emulateMedia({ media: 'print' });
	const printed = await page.evaluate(() => Math.round(document.querySelector('article')?.getBoundingClientRect().height ?? 0));
	if (Math.abs(printed - 1123) > 2) errors.push(`${scheme}: the poster prints ${printed}px tall, not one A4 page`);
	await page.screenshot({ path: `${out}/host-poster-print-${scheme}.png`, fullPage: true });
	await page.emulateMedia({ media: 'screen' });
	await shot('host-guide', '/hosts', 'Get guests to your party');
	await shot('post', `/p/${post.id}`, 'See you there!');
	// Tagging people on your own post.
	await shot('own-post', '/p/77777777-7777-4777-8777-777777777777', 'What a night');
	await page.getByRole('button', { name: 'More options' }).click();
	await page.getByRole('button', { name: 'Tag people' }).click();
	await page.getByRole('button', { name: /Ana/ }).click();
	await page.getByRole('button', { name: 'Save (1)' }).click();
	await page.getByRole('dialog', { name: 'Tag people' }).waitFor({ state: 'hidden' });
	await shot('profile', `/u/${ana.id}`, 'Out every weekend');
	await page.getByRole('img', { name: 'Single and looking' }).waitFor();
	await page.getByRole('link', { name: /Followers/ }).first().click();
	await page.waitForURL(/\/followers$/);
	await page.getByRole('button', { name: 'Following' }).first().waitFor();
	await page.screenshot({ path: `${out}/followers-${scheme}.png` });
	await page.getByRole('link', { name: /^Following/ }).click();
	await page.waitForURL(/\/following$/);
	await shot('me', '/me', 'Your parties');
	await shot('inbox', '/chat', 'See you all there');
	await shot('chat', '/chat/chat1', 'Live message arrived');
	await page.getByPlaceholder('Message…').fill('Be there at 10');
	await page.keyboard.press('Enter');
	await page.getByText('Be there at 10').waitFor();
	await shot('host', '/host', 'Publish party');
	await page.getByLabel("What's the party?").fill('Garden Disco');
	await page.getByRole('button', { name: 'Tap to search or pick the spot on the map' }).click();
	const canvas = page.locator('.maplibregl-canvas');
	await canvas.waitFor({ timeout: 15_000 });
	// Zooming out must keep the same map: it used to be rebuilt at the start zoom on every move.
	await canvas.evaluate((el) => el.setAttribute('data-first', ''));
	for (let i = 0; i < 3; i++) {
		await page.getByRole('button', { name: 'Zoom out' }).click();
		await page.waitForTimeout(400);
	}
	if (!(await page.locator('.maplibregl-canvas[data-first]').count())) throw new Error('The map was rebuilt after zooming out');
	await page.getByLabel('Search a place or address').fill('shoreditch');
	await page.getByRole('option', { name: /Shoreditch Rooftop/ }).click();
	await page.screenshot({ path: `${out}/host-map-${scheme}.png` });
	await page.getByRole('button', { name: 'Done' }).click();
	await page.getByText('Shoreditch Rooftop').first().waitFor();
	await page.getByRole('button', { name: 'Publish party' }).click();
	await page.waitForURL(/\/e\/33333333/);
	await shot('guests', `/e/${party.id}/guests`, 'Asked to come');
	await page.getByRole('button', { name: 'Approve' }).click();
	await page.getByText('Going (2)').waitFor();
	await page.getByRole('button', { name: 'Arrived?' }).first().click();
	await page.getByRole('button', { name: 'Here' }).first().waitFor();
	await shot('insights', `/e/${party.id}/insights`, 'How guests found it');
	await shot('notifications', '/notifications', 'Amazing!');
	await shot('settings', '/settings', 'Who can message you');
	await page.getByText('Heart on your profile').scrollIntoViewIfNeeded();
	await page.screenshot({ path: `${out}/settings-hearts-${scheme}.png` });
	await page.getByRole('button', { name: 'Delete account' }).click();
	await page.getByText('Why are you leaving?').waitFor();
	await page.screenshot({ path: `${out}/delete-account-${scheme}.png` });
	await page.getByRole('button', { name: 'Keep my account' }).click();
	await page.getByRole('radio', { name: 'Miles' }).click();
	await page.getByRole('switch', { name: /Hide like counts/ }).check();
	await shot('nearby-miles', '/nearby', 'mi away');
	await page.getByText('Within 16 mi').waitFor({ state: 'attached' });
	await shot('feed-hidden-likes', '/feed', 'What a night');
	if (await page.getByText('17 likes').count()) errors.push(`${scheme}: like counts still show with "Hide like counts" on`);
	await page.goto(`${site}/settings`);
	await page.getByRole('radio', { name: 'Kilometres' }).click();
	await page.getByRole('switch', { name: /Hide like counts/ }).uncheck();
	await shot('moderation-feedback', '/moderation/feedback', 'Let me filter parties by music');
	await page.getByRole('button', { name: 'Shipped' }).click();
	await page.getByText(/You asked, we built it/).first().waitFor();
	await page.goto(`${site}/settings`);
	await page.getByRole('link', { name: 'Reports to review' }).click();
	await page.getByText('Post by @ana').waitFor();
	await page.getByText('All time: 1,234').waitFor();
	if (!calls.get('POST /visits')) errors.push(`${scheme}: opening the website wasn't counted as a visit`);
	await page.screenshot({ path: `${out}/moderation-${scheme}.png` });
	await page.getByRole('button', { name: 'Remove post' }).click();
	await page.getByLabel('Note for the log (optional)').fill('Spam');
	await page.getByRole('dialog').getByRole('button', { name: 'Remove post' }).click();
	await page.getByText('Post by @ana').waitFor({ state: 'hidden' });
	await page.goBack();
	await page.getByRole('link', { name: 'Send feedback' }).click();
	await page.getByText('Every message is read by Mateo').waitFor();
	await page.getByText('Added this week, thank you!').waitFor();
	await page.screenshot({ path: `${out}/feedback-${scheme}.png`, fullPage: true });
	await page.getByRole('radio', { name: 'I have an idea' }).click();
	await page.getByLabel('Your feedback').fill('A dark map');
	await page.getByRole('button', { name: 'Send' }).click();
	await page.getByText('Thanks! Mateo will read it.').waitFor();
	await shot('saved', '/saved', 'Parties');
	await shot('new-post', '/new', 'Choose photos');
	await page.locator('input[type=file]').first().setInputFiles({
		name: 'night.png', mimeType: 'image/png',
		buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8/5+hHgAHggJ/PchI7wAAAABJRU5ErkJggg==', 'base64')
	});
	await page.getByAltText('Photo 1').waitFor();
	await page.getByPlaceholder('Say something').fill('Testing');
	await page.getByRole('checkbox').uncheck();
	await page.getByRole('button', { name: 'Share' }).click();
	await page.waitForURL(/\/p\//);
	await leave();
	await page.goto(`${site}/search`);
	await page.getByPlaceholder('Search people').fill('an');
	await page.getByText('@ana').waitFor();
	await page.screenshot({ path: `${out}/search-${scheme}.png` });

	// Desktop layout.
	await page.setViewportSize({ width: 1280, height: 860 });
	await shot('feed-desktop', '/feed', 'What a night');
	await leave();
	await page.waitForTimeout(200);
	await context.close();
}
await browser.close();
server.close();

// Usage stats went out like the apps', and never with anything personal.
const names = new Set(events.map((e) => e.event));
for (const name of ['$screen', 'auth_succeeded', 'account_created', 'onboarding_completed', 'walkthrough_shown', 'walkthrough_completed', 'post_liked', 'rsvp_changed', 'feedback_sent', 'post_created']) {
	if (!names.has(name)) errors.push(`Usage stats: no ${name} event was sent`);
}
for (const e of events) {
	if (e.properties?.platform !== 'web') errors.push(`Usage stats: ${e.event} without platform web`);
	if (JSON.stringify(e).includes('mateo@') || JSON.stringify(e).includes('Testing')) errors.push(`Usage stats: ${e.event} carries personal data`);
}

if (errors.length) {
	console.error(`Console errors:\n${errors.join('\n')}`);
	process.exit(1);
}
console.log(`All pages opened without errors; screenshots in ${out}/`);
