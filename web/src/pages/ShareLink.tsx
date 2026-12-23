import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { analytics } from '#lib/analytics.js';
import { api, ApiError, inviteFlyer } from '#lib/api/client.js';
import type { InviteFlyer } from '#lib/api/types.js';
import { coverFor, eventTime } from '#lib/format.js';
import { session } from '#lib/session.js';
import { useStore } from '#lib/store.js';
import { Icon } from '#lib/ui/Icon.js';
import { DirectionsButton } from '#lib/ui/DirectionsButton.js';
import { Spinner } from '#lib/ui/Spinner.js';
import { t, tn } from '#lib/i18n/index.js';
import s from './ShareLink.module.css';

/**
 * A party's share link (meetbry.com/i/<token>), opened by anyone. People
 * without an account see the flyer (with directions for a public party) and
 * sign in to RSVP; signed-in people go straight to the party. Never shows who
 * is going, or where a private party is.
 */
export default function ShareLink() {
	useStore(session);
	const token = useParams().token ?? '';
	const navigate = useNavigate();
	const [flyer, setFlyer] = useState<InviteFlyer | null>(null);
	const [error, setError] = useState<string | null>(null);
	const signedIn = !!session.current;

	useEffect(() => {
		analytics.capture('share_link_opened', { signed_in: signedIn });
		if (signedIn) {
			api.openInvite(token).then(
				(r) => navigate(`/e/${r.event_id}`, { replace: true }),
				(e: unknown) => setError(message(e))
			);
		} else {
			inviteFlyer(token).then(setFlyer, (e: unknown) => setError(message(e)));
		}
	}, [token, signedIn, navigate]);

	const next = `/signin?mode=code&next=${encodeURIComponent(`/i/${token}`)}`;
	return (
		<main className={s.main}>
			<title>{`${flyer?.title ?? t('A party')} · Meetbry`}</title>
			<Link to="/" className={s.brand} aria-label="Meetbry home">
				<img src="/icon.svg" alt="" width="32" height="32" />
				<span>Meetbry</span>
			</Link>
			{error ? (
				<div className={s.card}>
					<h1>{t("This link isn't working")}</h1>
					<p className="muted">{error}</p>
					<Link className="btn outline" to="/">
						{t('Go to Meetbry')}
					</Link>
				</div>
			) : !flyer ? (
				<Spinner />
			) : (
				<article className={s.card}>
					<div className={s.cover} style={{ background: flyer.cover_url ? undefined : coverFor(flyer.title) }}>
						{flyer.cover_url && <img src={flyer.cover_url} alt="" />}
					</div>
					{flyer.status === 'cancelled' && <p className={s.cancelled}>{t('This party is cancelled')}</p>}
					<div>
						<p className="overline">{flyer.is_private ? t('Private party') : t('Party')}</p>
						<h1>{flyer.title}</h1>
						<p>{eventTime(flyer.starts_at)}</p>
						<p className="muted">
							{t('Hosted by {name}', { name: flyer.host.name })} · {tn('{n} person going', '{n} people going', flyer.going_count)}
						</p>
					</div>
					{flyer.description && <p className={s.description}>{flyer.description}</p>}
					{flyer.status === 'published' && (
						<Link className="btn primary block" to={next}>
							{flyer.is_private ? t('Ask to join') : t("I'm going")}
						</Link>
					)}
					{flyer.place && flyer.status === 'published' && (
						// Public parties only: a private party's place goes to approved guests (docs/security.md).
						<div className={s.place}>
							<p>
								<Icon name="place" size={18} /> <strong>{flyer.place.venue_name ?? t('On the map')}</strong>
							</p>
							<DirectionsButton lat={flyer.place.lat} lng={flyer.place.lng} label={flyer.place.venue_name} className="btn outline block" />
						</div>
					)}
					<p className="muted">
						{flyer.is_private ? `${t('The host approves every guest.')} ` : ''}
						{t("Sign in with Google or your email first, so hosts know who's coming. No app needed.")}
					</p>
					<aside className={s.safety}>
						<strong>{t('Private by design')}</strong>
						<ul>
							<li>{t("Nobody can see who's going from this page.")}</li>
							{flyer.is_private && <li>{t('Where it is goes only to the guests the host approves.')}</li>}
							<li>{t('Hosts can block anyone and turn this link off at any time.')}</li>
						</ul>
						<Link to="/safety">{t('How we keep you safe')}</Link>
					</aside>
				</article>
			)}
		</main>
	);
}

function message(e: unknown) {
	if (e instanceof ApiError && e.status === 404) return t('The host may have turned it off. Ask them for a new link.');
	return e instanceof Error ? e.message : t('Something went wrong');
}
