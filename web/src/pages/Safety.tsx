import { Link } from 'react-router';
import { t } from '#lib/i18n/index.js';
import shared from './ShareLink.module.css';
import s from './Safety.module.css';

/**
 * meetbry.com/safety: the protections Meetbry actually has, in plain words.
 * Open to everyone, linked from Settings and from party share links. Only
 * what the code enforces goes here (docs/security.md); the apps say the same.
 */
export default function Safety() {
	const points: [string, string, string][] = [
		[
			'📍',
			t('Your location stays yours'),
			t("Your location is used to find parties near you. It isn't saved to your profile or shown to anyone, and there's no live location sharing. A photo you post carries only the area, never the exact spot.")
		],
		[
			'🔒',
			t('The door stays private'),
			t('For a private party, only the host and the guests they approve see the exact place. Everyone else sees the area, to about a kilometre.')
		],
		[
			'👥',
			t("Who's going stays private"),
			t("People without an account never see who's going. On Meetbry, only friends (people who follow each other) see that you're going, unless you change it in Settings.")
		],
		[
			'🔗',
			t('Links the host controls'),
			t("A party's invite link and its QR code can be turned off or replaced by the host at any time. Old links stop working at once.")
		],
		[
			'✋',
			t('Blocking cuts every tie'),
			t("When you block someone, they stop following you, come off your parties' guest lists, and can't RSVP to your parties, follow you or message you. They aren't told.")
		],
		[
			'🛡️',
			t('Reports reach real people'),
			t('Report a post, comment, party, message or person from its menu, and our moderators review it. Photos and captions are checked before anyone sees them.')
		]
	];
	return (
		<main className={shared.main}>
			<title>{`${t('How we keep you safe')} · Meetbry`}</title>
			<Link to="/" className={shared.brand} aria-label="Meetbry home">
				<img src="/icon.svg" alt="" width="32" height="32" />
				<span>Meetbry</span>
			</Link>
			<article className={shared.card}>
				<h1>{t('How we keep you safe')}</h1>
				<p className="muted">
					{t("Meetbry is for meeting people at parties, not for finding people who don't want to be found. This is what we do about it.")}
				</p>
				<ul className={s.points}>
					{points.map(([icon, title, body]) => (
						<li key={title}>
							<span className={s.icon} aria-hidden="true">
								{icon}
							</span>
							<div>
								<strong>{title}</strong>
								<p className="muted">{body}</p>
							</div>
						</li>
					))}
				</ul>
				<p className={s.emergency}>{t("If you're ever in danger, call 999 in the UK, or your local emergency number.")}</p>
			</article>
		</main>
	);
}
