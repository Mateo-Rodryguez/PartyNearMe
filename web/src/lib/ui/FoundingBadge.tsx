import { t } from '#lib/i18n/index.js';
import s from './FoundingBadge.module.css';

/**
 * The small "Founding member" pill next to someone's name on their profile,
 * the same as the apps. Moderators give it by hand to people who helped shape
 * Meetbry early on.
 */
export function FoundingBadge({ show }: { show: boolean | undefined }) {
	if (!show) return null;
	return (
		<span className={s.badge} title={t('One of the people who helped shape Meetbry early on')}>
			<svg width="12" height="12" viewBox="0 0 24 24" aria-hidden="true">
				<path d="M12 2l2.2 6.6L21 11l-6.8 2.4L12 20l-2.2-6.6L3 11l6.8-2.4z" />
			</svg>
			{t('Founding member')}
		</span>
	);
}
