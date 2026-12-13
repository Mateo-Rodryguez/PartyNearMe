import { useState } from 'react';
import { api } from '#lib/api/client.js';
import type { ReportTarget } from '#lib/api/types.js';
import { toast } from '#lib/toast.js';
import { Sheet } from './Sheet.js';
import s from './ReportSheet.module.css';
import { t } from '#lib/i18n/index.js';

// The same reasons as the apps, so moderators see one list. They're sent in English; people see them in their language.
const reasons = ['Spam', 'Nudity or sexual content', 'Harassment or hate', 'Violence or dangerous behaviour', 'Illegal (e.g. drugs)', 'Something else'];
const reasonLabel = (reason: string) =>
	({
		Spam: t('Spam'),
		'Nudity or sexual content': t('Nudity or sexual content'),
		'Harassment or hate': t('Harassment or hate'),
		'Violence or dangerous behaviour': t('Violence or dangerous behaviour'),
		'Illegal (e.g. drugs)': t('Illegal (e.g. drugs)'),
		'Something else': t('Something else')
	})[reason] ?? reason;

function reportTitle(target: ReportTarget): string {
	switch (target) {
		case 'post':
			return t('Report this post?');
		case 'comment':
			return t('Report this comment?');
		case 'event':
			return t('Report this party?');
		case 'user':
			return t('Report this person?');
		case 'message':
			return t('Report this message?');
		default:
			return t('Report this?');
	}
}

export function ReportSheet({ open, onClose, target, targetId }: { open: boolean; onClose: () => void; target: ReportTarget; targetId: string }) {
	const [reason, setReason] = useState(reasons[0]);
	const [busy, setBusy] = useState(false);

	async function send() {
		setBusy(true);
		try {
			await api.report(target, targetId, reason);
			toast.show(t("Thanks. We'll review it and let you know."));
			onClose();
		} catch (e) {
			toast.show(e instanceof Error ? e.message : t("Couldn't send that"));
		} finally {
			setBusy(false);
		}
	}

	return (
		<Sheet open={open} onClose={onClose} title={reportTitle(target)}>
			<p className="muted">{t('Why are you reporting it? We review every report.')}</p>
			<div className={s.reasons} role="radiogroup">
				{reasons.map((r) => (
					<label key={r}>
						<input type="radio" name="reason" value={r} checked={reason === r} onChange={() => setReason(r)} /> {reasonLabel(r)}
					</label>
				))}
			</div>
			<div className={s.row}>
				<button className="btn" onClick={onClose}>
					{t('Cancel')}
				</button>
				<button className="btn primary" disabled={busy} onClick={send}>
					{t('Report')}
				</button>
			</div>
		</Sheet>
	);
}
