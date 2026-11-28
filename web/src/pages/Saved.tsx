import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { api } from '#lib/api/client.js';
import type { Event, Post } from '#lib/api/types.js';
import { usePaged } from '#lib/paged.js';
import { Empty } from '#lib/ui/Empty.js';
import { EventCard } from '#lib/ui/EventCard.js';
import { LoadMore } from '#lib/ui/LoadMore.js';
import { Photo } from '#lib/ui/Photo.js';
import { Spinner } from '#lib/ui/Spinner.js';
import { PageHeader } from './PageHeader.js';
import s from './Saved.module.css';
import { t } from '#lib/i18n/index.js';

/** Posts and parties this person bookmarked. */
export default function Saved() {
	const [tab, setTab] = useState<'posts' | 'parties'>('posts');
	const [parties, setParties] = useState<Event[] | null>(null);
	const posts = usePaged<Post>(
		async (cursor) => {
			const page = await api.savedPosts(cursor);
			return { items: page.posts, next: page.next_cursor ?? null };
		},
		() => 'saved'
	);

	useEffect(() => {
		void posts.refresh();
		api.savedEvents().then(setParties, () => setParties([]));
	}, [posts]);

	return (
		<>
			<title>{`${t('Saved')} · Meetbry`}</title>
			<PageHeader title={t('Saved')} back />
			<div className={s.tabs} role="tablist">
				<button role="tab" aria-selected={tab === 'posts'} onClick={() => setTab('posts')}>
					{t('Posts')}
				</button>
				<button role="tab" aria-selected={tab === 'parties'} onClick={() => setTab('parties')}>
					{t('Parties')}
				</button>
			</div>
			{tab === 'posts' ? (
				<>
					<div className={s.grid}>
						{posts.items.map(
							(post) =>
								post.media[0] && (
									<Link key={post.id} to={`/p/${post.id}`} aria-label={post.caption ?? t('Photo')}>
										<Photo media={post.media[0]} sizes="210px" square />
									</Link>
								)
						)}
					</div>
					{posts.loadedOnce && !posts.items.length ? (
						<Empty title={t('No saved posts')}>{t('Tap the bookmark on a post to keep it here.')}</Empty>
					) : (
						<LoadMore list={posts} />
					)}
				</>
			) : !parties ? (
				<Spinner />
			) : !parties.length ? (
				<Empty title={t('No saved parties')}>{t('Tap the bookmark on a party to keep it here.')}</Empty>
			) : (
				<div className={s.list}>
					{parties.map((event) => (
						<EventCard key={event.id} event={event} />
					))}
				</div>
			)}
		</>
	);
}
