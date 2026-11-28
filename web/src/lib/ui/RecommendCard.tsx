import { useEffect, useState } from 'react';
import { analytics } from '#lib/analytics.js';
import { api } from '#lib/api/client.js';
import { toast } from '#lib/toast.js';
import { Icon } from './Icon.js';
import s from './RecommendCard.module.css';
import { t } from '#lib/i18n/index.js';

/**
 * "How likely are you to recommend Meetbry to a friend?" (0-10), the Net
 * Promoter Score, at the top of Home when lib/recommend.ts says it's time. The
 * app grows by word of mouth, so this is the number that matters most.
 */
export function RecommendCard({ onDone }: { onDone: () => void }) {
	const [score, setScore] = useState<number | null>(null);
	const [reason, setReason] = useState('');
	const [busy, setBusy] = useState(false);
	useEffect(() => analytics.capture('recommend_shown'), []);

	async function send() {
		if (score === null) return;
		setBusy(true);
		try {
			await api.sendFeedback('nps', { score, body: reason, screen: 'home' });
			toast.show(score >= 9 ? t('Thank you! Tell a friend tonight') : t('Thanks, this helps us improve'));
			onDone();
		} catch (err) {
			toast.show(err instanceof Error ? err.message : t("Couldn't send that"));
		} finally {
			setBusy(false);
		}
	}

	return (
		<section className={s.card} aria-label={t('Would you recommend Meetbry?')}>
			<div className={s.top}>
				<h2>{t('How likely are you to recommend Meetbry to a friend?')}</h2>
				<button
					className={s.close}
					aria-label={t('Not now')}
					onClick={() => {
						analytics.capture('recommend_dismissed');
						onDone();
					}}
				>
					<Icon name="close" size={18} />
				</button>
			</div>
			<div className={s.scale} role="radiogroup" aria-label={t('Score from 0 to 10')}>
				{Array.from({ length: 11 }, (_, n) => (
					<button key={n} role="radio" aria-checked={score === n} onClick={() => setScore(n)}>
						{n}
					</button>
				))}
			</div>
			<div className={`${s.ends} muted`}>
				<span>{t('Not likely')}</span>
				<span>{t('Very likely')}</span>
			</div>
			{score !== null && (
				<>
					<textarea
						className="field"
						rows={2}
						maxLength={2000}
						aria-label={t('Why')}
						placeholder={score >= 9 ? t('What do you love most? (optional)') : t('What would make it a 10? (optional)')}
						value={reason}
						onChange={(e) => setReason(e.target.value)}
					/>
					<button className={`btn primary ${s.send}`} disabled={busy} onClick={send}>
						{busy ? t('Sending…') : t('Send')}
					</button>
				</>
			)}
		</section>
	);
}
