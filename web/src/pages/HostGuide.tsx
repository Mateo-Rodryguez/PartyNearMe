import { Link } from 'react-router';
import { t } from '#lib/i18n/index.js';
import shared from './ShareLink.module.css';
import s from './Safety.module.css';

/**
 * meetbry.com/hosts: a one-page guide for organisers on getting guests to a
 * party with Meetbry's free tools. Public, so it can be sent to anyone who
 * runs nights. The apps link here from the invite link card.
 */
export default function HostGuide() {
	const steps: [string, string, string][] = [
		[
			'1',
			t('Make the party'),
			t('In the app or on meetbry.com, add a cover photo, the time and the spot. Public parties also show up for people nearby.')
		],
		[
			'2',
			t('Send your invite link'),
			t('On your party, tap Share link and drop it in group chats, DMs or your bio. Anyone can open it, no app needed.')
		],
		[
			'3',
			t('Put it on your story'),
			t('Story picture makes an image of your party. Share it to your Instagram story, then add a Link sticker and paste your invite link.')
		],
		[
			'4',
			t('Print the poster'),
			t('Poster to print gives you an A4 page with a big QR code. Put it up at the door, the bar or a noticeboard.')
		],
		[
			'5',
			t('Guests find their way'),
			t('Your link has Get directions, which opens Apple Maps, Google Maps or Waze. For a private party, only the guests you approve see where it is.')
		],
		[
			'6',
			t('On the night'),
			t("Guests tap I'm here when they arrive, and Insights shows you how many came and how they found the party.")
		]
	];
	return (
		<main className={shared.main}>
			<title>{`${t('Get guests to your party')} · Meetbry`}</title>
			<Link to="/" className={shared.brand} aria-label="Meetbry home">
				<img src="/icon.svg" alt="" width="32" height="32" />
				<span>Meetbry</span>
			</Link>
			<article className={shared.card}>
				<h1>{t('Get guests to your party')}</h1>
				<p className="muted">{t('Hosting on Meetbry is free. This is how to get the word out in five minutes.')}</p>
				<ol className={s.points}>
					{steps.map(([n, title, body]) => (
						<li key={n}>
							<span className={s.icon} aria-hidden="true">
								{n}
							</span>
							<div>
								<strong>{title}</strong>
								<p className="muted">{body}</p>
							</div>
						</li>
					))}
				</ol>
				<p className="muted">
					{t("You stay in control: turn your link off or make a new one any time, approve every guest at a private party, and block anyone. People with the link never see who's going.")}{' '}
					<Link to="/safety">{t('How we keep you safe')}</Link>
				</p>
				<Link className="btn primary block" to="/host">
					{t('Host a party')}
				</Link>
			</article>
		</main>
	);
}
