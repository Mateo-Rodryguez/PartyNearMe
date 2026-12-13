import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { api } from '#lib/api/client.js';
import type { Notification } from '#lib/api/types.js';
import { coverFor, nameOf, timeAgo } from '#lib/format.js';
import { unread } from '#lib/unread.js';
import { Avatar } from '#lib/ui/Avatar.js';
import { Empty } from '#lib/ui/Empty.js';
import { Skeleton } from '#lib/ui/Skeleton.js';
import { PageHeader } from './PageHeader.js';
import s from './Notifications.module.css';
import { t, tj } from '#lib/i18n/index.js';

const known = new Set([
	'like',
	'comment',
	'tag',
	'follow',
	'rsvp',
	'request',
	'reminder',
	'feedback_shipped',
	'founding',
	'report_actioned',
	'report_dismissed'
]);
/** Notes from us rather than from another person: shown with the app's mark instead of an avatar. */
const fromUs = new Set(['feedback_shipped', 'founding', 'report_actioned', 'report_dismissed']);

function href(n: Notification): string {
	if ((n.type === 'like' || n.type === 'tag' || n.type === 'comment') && n.post_id)
		return `/p/${n.post_id}${n.type === 'comment' ? '#comments' : ''}`;
	if (n.type === 'follow' && n.actor) return `/u/${n.actor.id}`;
	if (n.type === 'feedback_shipped') return '/feedback';
	if (n.type === 'founding') return '/me';
	if (n.type === 'report_actioned' || n.type === 'report_dismissed') return '/safety';
	if (n.event_id) return `/e/${n.event_id}`;
	return '/notifications';
}

function Text({ n }: { n: Notification }) {
	const who = <strong>{n.actor ? nameOf(n.actor) : t('Someone')}</strong>;
	const party = <strong>{n.event_title ?? t('a party')}</strong>;
	switch (n.type) {
		case 'like':
			return <>{tj('{name} liked your photo.', { name: who })}</>;
		case 'comment':
			return <>{tj('{name} commented: {comment}', { name: who, comment: n.comment_text })}</>;
		case 'tag':
			return <>{tj('{name} tagged you in a photo.', { name: who })}</>;
		case 'follow':
			return <>{tj('{name} started following you.', { name: who })}</>;
		case 'request':
			return <>{tj('{name} asked to come to {party}.', { name: who, party })}</>;
		case 'feedback_shipped':
			return (
				<>
					<strong>{t('You asked, we built it.')}</strong> {t('What you suggested is in Meetbry now: “{idea}”', { idea: n.comment_text ?? '' })}
				</>
			);
		case 'founding':
			return (
				<>
					<strong>{t("You're a founding member.")}</strong> {t('Thanks for helping shape Meetbry. Your badge is on your profile now.')}
				</>
			);
		case 'report_actioned':
		case 'report_dismissed':
			return (
				<>
					<strong>{t('We reviewed your report.')}</strong>{' '}
					{n.type === 'report_actioned'
						? t('We took action. Thanks for helping keep Meetbry safe.')
						: t("It's within our rules, so it stays up. You can still block anyone you'd rather not see.")}
				</>
			);
		case 'rsvp':
			return <>{tj('{name} is going to {party}.', { name: who, party })}</>;
		default:
			return <>{tj('{party} is coming up soon. Get ready!', { party })}</>;
	}
}

/** Likes, comments, follows, RSVPs and party reminders. */
export default function Notifications() {
	const [items, setItems] = useState<Notification[] | null>(null);
	const [error, setError] = useState<string | null>(null);

	useEffect(() => {
		api.notifications().then(
			(page) => {
				setItems(page.notifications.filter((n) => known.has(n.type)));
				if (page.unread_count)
					void api.markNotificationsSeen().then(() => unread.clearNotifications(), () => undefined);
			},
			(e: unknown) => setError(e instanceof Error ? e.message : t('Something went wrong'))
		);
	}, []);

	return (
		<>
			<title>{`${t('Notifications')} · Meetbry`}</title>
			<PageHeader title={t('Notifications')} back />
			{error ? (
				<Empty title={t("Couldn't load notifications")}>{error}</Empty>
			) : !items ? (
				<Skeleton count={8} />
			) : !items.length ? (
				<Empty title={t('Nothing yet')}>{t('Likes, comments, new followers and party reminders show up here.')}</Empty>
			) : (
				<ul className={s.list}>
					{items.map((n) => (
						<li key={n.id} className={n.unread ? s.unread : undefined}>
							<Link to={href(n)}>
								{fromUs.has(n.type) ? (
									<span className={`${s.cover} ${s.us}`} aria-hidden="true">
										✦
									</span>
								) : n.actor ? (
									<Avatar person={n.actor} size={44} />
								) : (
									<span className={s.cover} style={{ background: coverFor(n.event_id ?? n.id) }} />
								)}
								<p>
									<Text n={n} />
									<span className="muted"> {timeAgo(n.created_at)}</span>
								</p>
								{n.post_thumbnail_url ? (
									<img src={n.post_thumbnail_url} alt="" width={48} height={48} loading="lazy" />
								) : (
									n.event_cover_url && <img src={n.event_cover_url} alt="" width={48} height={48} loading="lazy" />
								)}
							</Link>
						</li>
					))}
				</ul>
			)}
		</>
	);
}
