import { useEffect } from 'react';
import { Link, useNavigate } from 'react-router';
import { session } from '#lib/session.js';
import { useStore } from '#lib/store.js';
import s from './Landing.module.css';
import { t } from '#lib/i18n/index.js';

export default function Landing() {
	useStore(session);
	const navigate = useNavigate();
	// Signed in already: straight to the feed.
	useEffect(() => {
		if (session.current) navigate('/feed', { replace: true });
	}, [session.current, navigate]);

	return (
		<main className={s.landing}>
			<title>{t('Meetbry: find parties near you tonight')}</title>
			<meta property="og:title" content="Meetbry" />
			<meta property="og:description" content={t("See what's on tonight, find parties near you, and share the night.")} />
			<meta property="og:type" content="website" />
			<meta property="og:url" content="https://meetbry.com/" />
			<link rel="canonical" href="https://meetbry.com/" />
			<div className={s.glow} aria-hidden="true" />
			<section className={s.hero}>
				<img src="/icon.svg" alt="" width="72" height="72" className={s.logo} />
				<h1 className={s.wordmark}>Meetbry</h1>
				<p className={s.lead}>{t("See what's on tonight, find parties near you, and share the night with your friends.")}</p>
				<div className={s.cta}>
					<Link className="btn primary" to="/signin?mode=signup">
						{t('Create an account')}
					</Link>
					<Link className="btn outline" to="/signin">
						{t('Sign in')}
					</Link>
				</div>
			</section>
			<section className={s.points} aria-label={t('What you can do')}>
				<div>
					<h2>{t("What's on tonight")}</h2>
					<p className="muted">{t("Parties near you, tonight and this weekend, with who's going.")}</p>
				</div>
				<div>
					<h2>{t('RSVP with friends')}</h2>
					<p className="muted">{t("Say you're going, see which friends are in, and get the details.")}</p>
				</div>
				<div>
					<h2>{t('Share the night')}</h2>
					<p className="muted">{t('Post photos from the party and relive it with everyone who was there.')}</p>
				</div>
			</section>
			<footer className="muted">
				<a href="/legal/privacy">{t('Privacy')}</a> · <a href="/legal/terms">{t('Terms')}</a>
			</footer>
		</main>
	);
}
