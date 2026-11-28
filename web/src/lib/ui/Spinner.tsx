import s from './Spinner.module.css';
import { t } from '#lib/i18n/index.js';

export function Spinner({ label }: { label?: string }) {
	return (
		<div className={s.wrap} role="status">
			<span className={s.spinner} aria-hidden="true" />
			<span className="visually-hidden">{label ?? t('Loading')}</span>
		</div>
	);
}
