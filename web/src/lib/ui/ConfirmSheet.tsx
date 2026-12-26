import { confirmation } from '#lib/confirm.js';
import { t } from '#lib/i18n/index.js';
import { useStore } from '#lib/store.js';
import s from './ConfirmSheet.module.css';
import { Sheet } from './Sheet.js';

/** The question lib/confirm.ts is asking, if any, with its button and Cancel. */
export function ConfirmSheet() {
	const { current } = useStore(confirmation);
	return (
		<Sheet open={current !== null} onClose={() => confirmation.answer(false)} title={current?.question ?? ''}>
			{current && (
				<>
					<button
						type="button"
						className={`btn block ${current.danger ? `danger ${s.danger}` : 'primary'}`}
						autoFocus
						onClick={() => confirmation.answer(true)}
					>
						{current.confirm}
					</button>
					<button type="button" className="btn block outline" onClick={() => confirmation.answer(false)}>
						{t('Cancel')}
					</button>
				</>
			)}
		</Sheet>
	);
}
