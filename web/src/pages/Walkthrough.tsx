import { useEffect, useRef } from 'react';
import { useNavigate } from 'react-router';
import { t } from '#lib/i18n/index.js';
import { useStore } from '#lib/store.js';
import { Icon, type IconName } from '#lib/ui/Icon.js';
import { STEPS, walkthrough } from '#lib/walkthrough.js';
import s from './Walkthrough.module.css';

const ICONS: Record<(typeof STEPS)[number]['key'], IconName> = { map: 'place', rsvp: 'check', chat: 'comment', share: 'add' };

const copy = (key: (typeof STEPS)[number]['key']): [string, string] => {
	switch (key) {
		case 'map':
			return [
				t('Find parties near you'),
				t("Parties shows what's on around you. Filter by tonight, this weekend or the kind of party, then open one to see where it is and who's hosting.")
			];
		case 'rsvp':
			return [
				t("Say you're going"),
				t("On a party, say you're going or interested. For a private party, ask to join and the host lets you in. We'll remind you before it starts.")
			];
		case 'chat':
			return [t('Chat with friends and hosts'), t('Chat is where you talk to friends and hosts, and where party invites arrive.')];
		case 'share':
			return [t('Share the night'), t('Tap + to post photos from a party. Your friends see them on Home.')];
	}
};

/** The walkthrough card over a dimmed page, opening the page each step talks about. */
export function Walkthrough() {
	useStore(walkthrough);
	const navigate = useNavigate();
	const step = walkthrough.step;
	const index = walkthrough.index ?? 0;
	const nextButton = useRef<HTMLButtonElement>(null);
	useEffect(() => {
		if (step) {
			navigate(step.page);
			nextButton.current?.focus();
		}
	}, [step, navigate]);
	if (!step) return null;
	const [title, body] = copy(step.key);
	const last = index === STEPS.length - 1;
	return (
		<div className={s.scrim}>
			<section className={s.card} role="dialog" aria-modal="true" aria-labelledby="walkthrough-title" key={step.key}>
				<div className={s.head}>
					<span className={s.icon} aria-hidden="true">
						<Icon name={ICONS[step.key]} size={22} />
					</span>
					<span className={s.count}>{t('{n} of {total}', { n: index + 1, total: STEPS.length })}</span>
				</div>
				<h2 id="walkthrough-title">{title}</h2>
				<p className="muted">{body}</p>
				<div className={s.actions}>
					<div className={s.dots} aria-hidden="true">
						{STEPS.map((x, i) => (
							<span key={x.key} className={i <= index ? s.on : undefined} data-current={i === index || undefined} />
						))}
					</div>
					{!last && (
						<button className="btn" onClick={() => walkthrough.skip()}>
							{t('Skip')}
						</button>
					)}
					<button ref={nextButton} className="btn primary" onClick={() => walkthrough.next()}>
						{last ? t("Let's go") : t('Next')}
					</button>
				</div>
			</section>
		</div>
	);
}
