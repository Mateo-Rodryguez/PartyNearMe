import { useEffect, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router';
import { api } from '#lib/api/client.js';
import type { FeedbackKind, FeedbackStatus, MyFeedback } from '#lib/api/types.js';
import { timeAgo } from '#lib/format.js';
import { toast } from '#lib/toast.js';
import { PageHeader } from './PageHeader.js';
import s from './Feedback.module.css';
import { t } from '#lib/i18n/index.js';

type Kind = Extract<FeedbackKind, 'love' | 'problem' | 'idea'>;
const kinds = (): { id: Kind; label: string; hint: string }[] => [
	{ id: 'love', label: t('I love something'), hint: t('What do you love?') },
	{ id: 'problem', label: t("Something's wrong"), hint: t('What happened, and what were you trying to do?') },
	{ id: 'idea', label: t('I have an idea'), hint: t('What should Meetbry do?') }
];

/** What each status means to the sender. Nothing here promises anything in return. */
export const feedbackStatus = (status: FeedbackStatus): { label: string; hint: string } =>
	({
		received: { label: t('Received'), hint: t('Mateo reads every message.') },
		planned: { label: t('Planned'), hint: t("We're going to build this.") },
		shipped: { label: t('Shipped'), hint: t("You asked, we built it. It's in Meetbry now.") }
	})[status];

/**
 * Settings > Send feedback, as in the apps: what people love, what got in
 * their way, or what they wish Meetbry did. Only we can read it. Below the
 * form, people can follow what happened to what they sent.
 */
export default function Feedback() {
	const navigate = useNavigate();
	const [kind, setKind] = useState<Kind>('love');
	const [text, setText] = useState('');
	const [busy, setBusy] = useState(false);
	const [sent, setSent] = useState<MyFeedback[] | null>(null);

	useEffect(() => {
		api.myFeedback().then(setSent, () => setSent([]));
	}, []);

	async function send(e: FormEvent) {
		e.preventDefault();
		setBusy(true);
		try {
			await api.sendFeedback(kind, { body: text, screen: 'feedback' });
			toast.show(t('Thanks! Mateo will read it.'));
			await navigate(-1);
		} catch (err) {
			toast.show(err instanceof Error ? err.message : t("Couldn't send that"));
		} finally {
			setBusy(false);
		}
	}

	return (
		<>
			<title>{`${t('Send feedback')} · Meetbry`}</title>
			<PageHeader title={t('Send feedback')} back />
			<form className={s.page} onSubmit={send}>
				<p className="muted">
					{t('Every message is read by Mateo, the founder. The most helpful ones can get a thank-you from us.')}{' '}
					{t('Tell us what you love, what got in your way, or what you wish Meetbry did.')}
				</p>
				<div className={s.chips} role="radiogroup" aria-label={t('Kind of feedback')}>
					{kinds().map((k) => (
						<button key={k.id} type="button" className="chip" role="radio" aria-checked={kind === k.id} onClick={() => setKind(k.id)}>
							{k.label}
						</button>
					))}
				</div>
				<textarea
					className="field"
					rows={6}
					maxLength={2000}
					aria-label={t('Your feedback')}
					placeholder={kinds().find((k) => k.id === kind)?.hint}
					value={text}
					onChange={(e) => setText(e.target.value)}
				/>
				<button className="btn primary block" disabled={!text.trim() || busy}>
					{busy ? t('Sending…') : t('Send')}
				</button>
			</form>
			{!!sent?.length && (
				<section className={s.sent} aria-labelledby="sent-title">
					<h2 id="sent-title" className="overline">
						{t("What you've sent")}
					</h2>
					<ul>
						{sent.map((f) => {
							const status = feedbackStatus(f.status);
							return (
								<li key={f.id}>
									<p className={s.body}>{f.body}</p>
									<p className={s.meta}>
										<span className={`${s.status} ${s[f.status]}`} title={status.hint}>
											{status.label}
										</span>
										{f.helpful && <span className={s.helpful}>✦ {t('Really helpful')}</span>}
										<span className="muted">{timeAgo(f.created_at)}</span>
									</p>
									{f.status === 'shipped' && <p className={s.shippedLine}>{status.hint}</p>}
									{f.note && <p className={s.note}>{t('“{note}” · Mateo', { note: f.note })}</p>}
								</li>
							);
						})}
					</ul>
				</section>
			)}
		</>
	);
}
