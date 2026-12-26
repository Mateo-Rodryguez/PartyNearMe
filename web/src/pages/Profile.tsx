import { useEffect, useState } from 'react';
import { ask } from '#lib/confirm.js';
import { Link, useNavigate } from 'react-router';
import { api } from '#lib/api/client.js';
import type { Event, Post, PublicProfile } from '#lib/api/types.js';
import { nameOf } from '#lib/format.js';
import { usePaged } from '#lib/paged.js';
import { readSaved, writeSaved } from '#lib/saved.js';
import { me } from '#lib/me.js';
import { session } from '#lib/session.js';
import { useStore } from '#lib/store.js';
import { toast } from '#lib/toast.js';
import { Avatar } from '#lib/ui/Avatar.js';
import { Empty } from '#lib/ui/Empty.js';
import { EventCard } from '#lib/ui/EventCard.js';
import { Icon } from '#lib/ui/Icon.js';
import { LoadMore } from '#lib/ui/LoadMore.js';
import { Photo } from '#lib/ui/Photo.js';
import { FoundingBadge } from '#lib/ui/FoundingBadge.js';
import { RelationshipHeart } from '#lib/ui/RelationshipHeart.js';
import { ReportSheet } from '#lib/ui/ReportSheet.js';
import { Sheet } from '#lib/ui/Sheet.js';
import { Skeleton } from '#lib/ui/Skeleton.js';
import { Spinner } from '#lib/ui/Spinner.js';
import { PageHeader } from './PageHeader.js';
import s from './Profile.module.css';
import { t } from '#lib/i18n/index.js';

/** Someone's profile, or your own at /me. Remounted per person, so state starts fresh. */
export default function Profile({ userId }: { userId: string }) {
	const own = userId === session.userId;
	const moderator = !!useStore(me).current?.is_moderator;
	const navigate = useNavigate();
	// Last visit's copy shows at once while the fresh one loads.
	const [profile, setProfile] = useState(() => readSaved<PublicProfile>(`profile.${userId}`));
	const [error, setError] = useState<string | null>(null);
	const [tab, setTab] = useState<'photos' | 'parties'>('photos');
	const [parties, setParties] = useState<Event[] | null>(null);
	const [menu, setMenu] = useState(false);
	const [reporting, setReporting] = useState(false);
	const posts = usePaged<Post>(
		async (cursor) => {
			const p = await api.userPosts(userId, cursor);
			return { items: p.posts, next: p.next_cursor ?? null };
		},
		() => `posts.${userId}`
	);

	useEffect(() => {
		api.user(userId).then(
			(p) => {
				setProfile(p);
				writeSaved(`profile.${userId}`, p);
			},
			(e: unknown) => setError(e instanceof Error ? e.message : t('Something went wrong'))
		);
		void posts.refresh();
	}, [userId, posts]);

	async function showParties() {
		setTab('parties');
		if (parties) return;
		const [hosting, going] = await Promise.all([api.myEvents(true), api.myEvents(false)]).catch(() => [[], []] as Event[][]);
		const seen = new Set<string>();
		setParties(
			[...hosting, ...going].filter((e) => !seen.has(e.id) && seen.add(e.id)).sort((a, b) => a.starts_at.localeCompare(b.starts_at))
		);
	}

	async function toggleFollow() {
		if (!profile) return;
		const on = !profile.is_following;
		const before = profile;
		setProfile({ ...profile, is_following: on, followers: profile.followers + (on ? 1 : -1) });
		try {
			await api.follow(profile.id, on);
		} catch (e) {
			setProfile(before);
			toast.show(e instanceof Error ? e.message : t("Couldn't save that"));
		}
	}

	async function message() {
		if (!profile) return;
		try {
			const chat = await api.startConversation(profile.id);
			await navigate(`/chat/${chat.id}`);
		} catch (e) {
			toast.show(e instanceof Error ? e.message : t("Couldn't start a chat"));
		}
	}

	/** Moderators only: the badge for people who helped shape Meetbry early on. */
	async function toggleFounding() {
		if (!profile) return;
		setMenu(false);
		const on = !profile.founding_member;
		try {
			await api.setFounding(profile.id, on);
			setProfile({ ...profile, founding_member: on });
			toast.show(on ? t('Founding badge given. They get a thank-you notification.') : t('Founding badge taken away'));
		} catch (err) {
			toast.show(err instanceof Error ? err.message : t("Couldn't do that"));
		}
	}

	async function toggleBlock() {
		if (!profile) return;
		setMenu(false);
		const on = !profile.is_blocked;
		if (on && !(await ask(`Block ${nameOf(profile)}? You won't see each other's posts or parties, and they can't message you.`, { confirm: t('Block'), danger: true }))) return;
		try {
			await api.block(profile.id, on);
			setProfile({ ...profile, is_blocked: on, is_following: on ? false : profile.is_following });
			toast.show(on ? t('Blocked') : t('Unblocked'));
		} catch {
			toast.show(t("Couldn't do that"));
		}
	}

	return (
		<>
			<title>{`${profile ? nameOf(profile) : 'Profile'} · Meetbry`}</title>
			<PageHeader
				title={profile?.username ? `@${profile.username}` : profile ? nameOf(profile) : 'Profile'}
				back={!own}
				actions={
					own ? (
						<Link className={s.icon} to="/settings" aria-label={t('Settings')} title={t('Settings')}>
							<Icon name="settings" />
						</Link>
					) : (
						profile && (
							<button className={s.icon} aria-label={t('More options')} onClick={() => setMenu(true)}>
								<Icon name="more" />
							</button>
						)
					)
				}
			/>

			{profile && !own && (
				<>
					<Sheet open={menu} onClose={() => setMenu(false)} title={nameOf(profile)}>
						<div className={s.menu}>
							<button
								className="btn block"
								onClick={() => {
									setMenu(false);
									setReporting(true);
								}}
							>
								{t('Report')}
							</button>
							{moderator && (
								<button className="btn block" onClick={toggleFounding}>
									{profile.founding_member ? t('Take away founding badge') : t('Give founding badge')}
								</button>
							)}
							<button className="btn block danger" onClick={toggleBlock}>
								{profile.is_blocked ? t('Unblock') : t('Block')}
							</button>
							<button className="btn block outline" onClick={() => setMenu(false)}>
								{t('Cancel')}
							</button>
						</div>
					</Sheet>
					<ReportSheet open={reporting} onClose={() => setReporting(false)} target="user" targetId={profile.id} />
				</>
			)}

			{error ? (
				<Empty title={t("Couldn't open this profile")}>{error}</Empty>
			) : !profile ? (
				<Skeleton kind="profile" />
			) : (
				<>
					<section className={s.top}>
						<Avatar person={profile} size={88} ring />
						<div className={s.stats}>
							<div>
								<strong>{profile.parties}</strong>
								<span>{t('Parties')}</span>
							</div>
							<div>
								<strong>
									{posts.items.length}
									{!posts.ended ? '+' : ''}
								</strong>
								<span>{t('Photos')}</span>
							</div>
							<Link to={`/u/${profile.id}/followers`}>
								<strong>{profile.followers}</strong>
								<span>{t('Followers')}</span>
							</Link>
							<Link to={`/u/${profile.id}/following`}>
								<strong>{profile.following}</strong>
								<span>{t('Following')}</span>
							</Link>
						</div>
					</section>
					<section className={s.about}>
						<h1>
							{nameOf(profile)} <RelationshipHeart status={profile.relationship_status} size={18} />{' '}
							<FoundingBadge show={profile.founding_member} />
						</h1>
						{profile.bio && <p className={s.bio}>{profile.bio}</p>}
						{!own && profile.is_blocked ? (
							<button className="btn block outline" onClick={toggleBlock}>
								{t('Unblock')}
							</button>
						) : (
							!own && (
								<div className={s.actions}>
									<button className={`btn ${profile.is_following ? '' : 'primary'}`} onClick={toggleFollow}>
										{profile.is_following ? t('Following') : t('Follow')}
									</button>
									<button className="btn" onClick={message}>
										{t('Message')}
									</button>
								</div>
							)
						)}
					</section>

					{own && (
						<div className={s.tabs} role="tablist">
							<button role="tab" aria-selected={tab === 'photos'} onClick={() => setTab('photos')}>
								{t('Photos')}
							</button>
							<button role="tab" aria-selected={tab === 'parties'} onClick={showParties}>
								{t('Your parties')}
							</button>
						</div>
					)}

					{tab === 'photos' ? (
						<>
							<div className={s.grid}>
								{posts.items.map(
									(post) =>
										post.media[0] && (
											<Link key={post.id} to={`/p/${post.id}`} aria-label={post.caption ?? t('Photo')}>
												<Photo media={post.media[0]} sizes="(min-width: 640px) 210px, 33vw" square />
											</Link>
										)
								)}
							</div>
							{posts.loadedOnce && !posts.items.length ? (
								<Empty title={t('No photos yet')}>{own ? t('Photos you post from parties show up here.') : ''}</Empty>
							) : (
								<LoadMore list={posts} />
							)}
						</>
					) : !parties ? (
						<Spinner />
					) : !parties.length ? (
						<Empty title={t('No parties yet')}>{t("Parties you host or say you're going to show up here.")}</Empty>
					) : (
						<div className={s.parties}>
							{parties.map((event) => (
								<EventCard key={event.id} event={event} />
							))}
						</div>
					)}
				</>
			)}
		</>
	);
}
