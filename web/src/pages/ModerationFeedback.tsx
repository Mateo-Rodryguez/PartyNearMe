import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { ask } from '#lib/confirm.js';
import { Link } from 'react-router';
import { api } from '#lib/api/client.js';
import type { FeedbackItem, FeedbackStatus } from '#lib/api/types.js';
import { nameOf, timeAgo } from '#lib/format.js';
import { toast } from '#lib/toast.js';
import { Avatar } from '#lib/ui/Avatar.js';
import { Empty } from '#lib/ui/Empty.js';
import { FoundingBadge } from '#lib/ui/FoundingBadge.js';
import { Sheet } from '#lib/ui/Sheet.js';
import { Spinner } from '#lib/ui/Spinner.js';
import { feedbackStatus } from './Feedback.js';
import { PageHeader } from './PageHeader.js';
import s from './Moderation.module.css';

const kindName = { love: 'Loves', problem: 'Problem', idea: 'Idea' } as const;
const filters: { id: FeedbackStatus | undefined; label: string }[] = [
	{ id: undefined, label: 'All' },
	{ id: 'received', label: 'New' },
	{ id: 'planned', label: 'Planned' },
	{ id: 'shipped', label: 'Shipped' }
];

/**
 * Moderators read what people wrote in Send feedback and tell them what
 * happened to it: planned, shipped (they get one "You asked, we built it"
 * notification), marked helpful, a short reply, or the founding member badge.
 * The server checks who's a moderator.
 */
export default function ModerationFeedback() {
	const [filter, setFilter] = useState<FeedbackStatus | undefined>(undefined);
	const [items, setItems] = useState<FeedbackItem[] | null>(null);
	const [ended, setEnded] = useState(false);
	const [error, setError] = useState<string | null>(null);
	const [replying, setReplying] = useState<FeedbackItem | null>(null);
	const [note, setNote] = useState('');
	const [busy, setBusy] = useState(false);

	const load = useCallback(() => {
		setError(null);
		setItems(null);
		api.moderationFeedback(filter).then(
			(list) => {
				setItems(list);
				setEnded(list.length < 50);
			},
			(e: unknown) => setError(e instanceof Error ? e.message : 'Something went wrong')
		);
	}, [filter]);
	useEffect(load, [load]);

	async function more() {
		const last = items?.at(-1);
		if (!last) return;
		const next = await api.moderationFeedback(filter, last.created_at);
		setItems((list) => [...(list ?? []), ...next]);
		setEnded(next.length < 50);
	}

	async function change(item: FeedbackItem, fields: Parameters<typeof api.updateFeedback>[1], done: string) {
		try {
			await api.updateFeedback(item.id, fields);
			setItems(
				(list) =>
					list?.map((i) =>
						i.id === item.id
							? {
									...i,
									...(fields.status && { status: fields.status }),
									...(fields.helpful !== undefined && { helpful: fields.helpful }),
									...(fields.note !== undefined && { note: fields.note }),
									...(fields.give_founding && i.sender && { sender: { ...i.sender, founding_member: true } })
								}
							: i
					) ?? null
			);
			toast.show(done);
		} catch (err) {
			toast.show(err instanceof Error ? err.message : "Couldn't do that");
		}
	}

	async function saveNote(e: FormEvent) {
		e.preventDefault();
		if (!replying) return;
		setBusy(true);
		await change(replying, { note: note.trim() || null }, note.trim() ? 'Reply saved. They see it under their message.' : 'Reply removed');
		setBusy(false);
		setReplying(null);
	}

	return (
		<>
			<title>Feedback · Meetbry</title>
			<PageHeader title="Feedback" back />
			<div className={s.filters} role="radiogroup" aria-label="Show">
				{filters.map((f) => (
					<button key={f.label} type="button" className="chip" role="radio" aria-checked={filter === f.id} onClick={() => setFilter(f.id)}>
						{f.label}
					</button>
				))}
			</div>
			{error && !items ? (
				<Empty title="Couldn't load feedback">
					{error}
					<p>
						<button className="btn" onClick={load}>
							Try again
						</button>
					</p>
				</Empty>
			) : !items ? (
				<Spinner />
			) : !items.length ? (
				<Empty title="Nothing here">Messages from Send feedback show up here.</Empty>
			) : (
				<div className={s.list}>
					{items.map((item) => (
						<article key={item.id} className={s.card}>
							<p className="overline">
								{kindName[item.kind]} · {feedbackStatus(item.status).label}
								{item.helpful ? ' · ✦ helpful' : ''} · {timeAgo(item.created_at)} · {item.platform}
								{item.app_version ? ` ${item.app_version}` : ''}
								{item.screen ? ` · ${item.screen}` : ''}
							</p>
							{item.sender ? (
								<Link className={s.sender} to={`/u/${item.sender.id}`}>
									<Avatar person={item.sender} size={28} />
									<span>{nameOf(item.sender)}</span>
									<FoundingBadge show={item.sender.founding_member} />
								</Link>
							) : (
								<p className={`muted ${s.small}`}>Their account was deleted</p>
							)}
							<p>{item.body}</p>
							{item.note && <p className={`muted ${s.small}`}>Your reply: “{item.note}”</p>}
							<div className={s.actions}>
								{item.status !== 'planned' && item.status !== 'shipped' && (
									<button className="btn outline" onClick={() => change(item, { status: 'planned' }, 'Marked planned')}>
										Planned
									</button>
								)}
								{item.status !== 'shipped' && item.sender && (
									<button
										className="btn primary"
										onClick={() => change(item, { status: 'shipped' }, 'Shipped. They get a "You asked, we built it" notification.')}
									>
										Shipped
									</button>
								)}
								<button
									className="btn outline"
									aria-pressed={item.helpful}
									onClick={() => change(item, { helpful: !item.helpful }, item.helpful ? 'No longer marked helpful' : 'Marked helpful')}
								>
									{item.helpful ? 'Helpful ✓' : 'Helpful'}
								</button>
								<button
									className="btn outline"
									onClick={() => {
										setReplying(item);
										setNote(item.note ?? '');
									}}
								>
									{item.note ? 'Edit reply' : 'Reply'}
								</button>
								{item.sender && !item.sender.founding_member && (
									<button
										className="btn outline"
										onClick={async () => {
											if (await ask(`Give ${item.sender ? nameOf(item.sender) : 'them'} the founding member badge? They get a thank-you notification.`, { confirm: 'Give badge' }))
												void change(item, { helpful: true, give_founding: true }, 'Founding badge given');
										}}
									>
										Give founding badge
									</button>
								)}
							</div>
						</article>
					))}
					{!ended && (
						<button className="btn outline" onClick={() => void more()}>
							Show older
						</button>
					)}
				</div>
			)}
			<Sheet open={!!replying} onClose={() => setReplying(null)} title="Reply to this message">
				<form className={s.confirm} onSubmit={saveNote}>
					<p className="muted">A short note they see under their message, like "Added in the next update". Never promise money or prizes.</p>
					<textarea className="field" rows={3} maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} />
					<button className="btn block primary" disabled={busy}>
						Save
					</button>
				</form>
			</Sheet>
		</>
	);
}
