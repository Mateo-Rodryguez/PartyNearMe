import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ask } from '#lib/confirm.js';
import { Link, useNavigate } from 'react-router';
import { analytics, isSharingUsage, setShareUsage } from '#lib/analytics.js';
import { api } from '#lib/api/client.js';
import type { AccountSettings, Interest, ListedPerson, OwnProfile } from '#lib/api/types.js';
import { config } from '#lib/config.js';
import { nameOf } from '#lib/format.js';
import { me as own } from '#lib/me.js';
import { shrink } from '#lib/photos.js';
import { prefs, type Theme } from '#lib/prefs.js';
import { session } from '#lib/session.js';
import { useStore } from '#lib/store.js';
import { walkthrough } from '#lib/walkthrough.js';
import { toast } from '#lib/toast.js';
import { Avatar } from '#lib/ui/Avatar.js';
import { HEART_MEANING, RelationshipHeart } from '#lib/ui/RelationshipHeart.js';
import { Sheet } from '#lib/ui/Sheet.js';
import { Spinner } from '#lib/ui/Spinner.js';
import { PageHeader } from './PageHeader.js';
import s from './Settings.module.css';
import { browserLanguage, LANGUAGES, languageChoice, setLanguage, t, type LanguageChoice } from '#lib/i18n/index.js';

// Same order and wording as the apps; only here do people see what each heart means.
const hearts = () =>
	[
		{ id: null, label: t("Don't show"), look: t('Nothing next to your name') },
		{ id: 'taken', label: HEART_MEANING.taken(), look: t('Full red heart') },
		{ id: 'talking', label: HEART_MEANING.talking(), look: t('Half-filled heart') },
		{ id: 'single', label: HEART_MEANING.single(), look: t('Outlined heart') }
	] as const;
const themes = (): { id: Theme; label: string }[] => [
	{ id: 'system', label: t('Same as device') },
	{ id: 'night', label: t('Night') },
	{ id: 'day', label: t('Day') }
];

/** The browser's language as its own name, e.g. "Español". */
const deviceLanguageName = () => LANGUAGES.find((l) => l.code === browserLanguage().language)?.name ?? 'English';

/** Profile, look, language, privacy, your stuff, and the account. */
export default function Settings() {
	useStore(prefs);
	const navigate = useNavigate();
	const [me, setMe] = useState<OwnProfile | null>(null);
	const [settings, setSettings] = useState<AccountSettings | null>(null);
	const [interests, setInterests] = useState<Interest[]>([]);
	const [blocked, setBlocked] = useState<ListedPerson[]>([]);
	const [displayName, setDisplayName] = useState('');
	const [username, setUsername] = useState('');
	const [bio, setBio] = useState('');
	const [saving, setSaving] = useState(false);
	const [deleting, setDeleting] = useState(false);
	const [sharing, setSharing] = useState(isSharingUsage);
	const [leavingReason, setLeavingReason] = useState('');
	const [confirmText, setConfirmText] = useState('');
	const [deleteBusy, setDeleteBusy] = useState(false);
	const avatarInput = useRef<HTMLInputElement>(null);

	useEffect(() => {
		api.me().then((p) => {
			setMe(p);
			setDisplayName(p.display_name ?? '');
			setUsername(p.username ?? '');
			setBio(p.bio ?? '');
		}, () => undefined);
		api.settings().then(setSettings, () => undefined);
		api.interests().then(setInterests, () => undefined);
		api.blockedUsers().then(setBlocked, () => undefined);
	}, []);

	async function saveProfile(e: FormEvent) {
		e.preventDefault();
		setSaving(true);
		try {
			const saved = await api.updateMe({ display_name: displayName.trim(), username: username.trim().replace(/^@/, ''), bio: bio.trim() });
			setMe(saved);
			own.set(saved);
			toast.show(t('Saved'));
		} catch (e) {
			toast.show(e instanceof Error ? e.message : t("Couldn't save that"));
		} finally {
			setSaving(false);
		}
	}

	async function setHeart(status: string | null) {
		try {
			setMe(await api.updateMe({ relationship_status: status }));
		} catch {
			toast.show(t("Couldn't save that"));
		}
	}

	async function toggleInterest(id: number) {
		if (!me) return;
		const ids = me.interest_ids.includes(id) ? me.interest_ids.filter((i) => i !== id) : [...me.interest_ids, id];
		try {
			setMe(await api.setInterests(ids));
		} catch {
			toast.show(t("Couldn't save that"));
		}
	}

	async function changeAvatar(files: FileList | null) {
		const file = files?.[0];
		if (!file) return;
		try {
			await api.setAvatar(await api.uploadPhoto(await shrink(file)));
			toast.show(t('New picture shows once we check it'));
		} catch (e) {
			toast.show(e instanceof Error ? e.message : t("Couldn't upload that"));
		}
	}

	async function setMessagesFrom(value: AccountSettings['messages_from']) {
		try {
			setSettings(await api.updateSettings({ messages_from: value }));
		} catch {
			toast.show(t("Couldn't save that"));
		}
	}

	async function setRsvpsVisibleTo(value: NonNullable<AccountSettings['rsvps_visible_to']>) {
		try {
			setSettings(await api.updateSettings({ rsvps_visible_to: value }));
		} catch {
			toast.show("Couldn't save that");
		}
	}

	async function unblock(person: ListedPerson) {
		try {
			await api.block(person.id, false);
			setBlocked((list) => list.filter((b) => b.id !== person.id));
		} catch {
			toast.show(t("Couldn't unblock"));
		}
	}

	async function signOut() {
		// Asked first, like in the apps, so a stray click doesn't sign anyone out.
		if (!(await ask(t('Sign out?'), { confirm: t('Sign out'), danger: true }))) return;
		analytics.capture('signed_out');
		analytics.flush();
		await session.signOut();
		await navigate('/', { replace: true });
	}

	async function deleteAccount(e: FormEvent) {
		e.preventDefault();
		setDeleteBusy(true);
		try {
			// Why people leave is the strongest signal there is; it's optional and never blocks deleting.
			if (leavingReason.trim()) await api.sendFeedback('leaving', { body: leavingReason, screen: 'settings' }).catch(() => undefined);
			await api.deleteAccount();
			analytics.flush(); // Sends account_deleted, the strongest "didn't like it" there is.
			session.set(null);
			await navigate('/', { replace: true });
		} catch (err) {
			toast.show(err instanceof Error ? err.message : t("Couldn't delete the account"));
		} finally {
			setDeleteBusy(false);
		}
	}

	return (
		<>
			<title>{`${t('Settings')} · Meetbry`}</title>
			<PageHeader title={t('Settings')} back />
			{!me ? (
				<Spinner />
			) : (
				<div className={s.page}>
					<section>
						<h2>{t('Profile')}</h2>
						<div className={s['avatar-row']}>
							<Avatar person={me} size={64} />
							<button className="btn" onClick={() => avatarInput.current?.click()}>
								{t('Change picture')}
							</button>
							{me.avatar_url && (
								<button className="btn outline" onClick={() => api.removeAvatar().then(() => setMe((m) => m && { ...m, avatar_url: null }))}>
									{t('Remove')}
								</button>
							)}
							<input ref={avatarInput} type="file" accept="image/*" hidden onChange={(e) => changeAvatar(e.currentTarget.files)} />
						</div>
						<form onSubmit={saveProfile}>
							<label>
								<span className="overline">{t('Name')}</span>
								<input className="field" maxLength={50} value={displayName} onChange={(e) => setDisplayName(e.target.value)} />
							</label>
							<label>
								<span className="overline">{t('Username')}</span>
								<input className="field" maxLength={30} autoCapitalize="off" value={username} onChange={(e) => setUsername(e.target.value)} />
							</label>
							<label>
								<span className="overline">{t('Bio')}</span>
								<textarea className="field" maxLength={300} rows={3} value={bio} onChange={(e) => setBio(e.target.value)} />
							</label>
							<button className="btn primary" disabled={saving}>
								{t('Save profile')}
							</button>
						</form>
					</section>

					<section>
						<h2>{t('Heart on your profile')}</h2>
						<div className={s.hearts} role="radiogroup" aria-label={t('Relationship status')}>
							{hearts().map((h) => (
								<button
									key={h.label}
									className={s['heart-row']}
									role="radio"
									aria-checked={me.relationship_status === h.id || (!me.relationship_status && h.id === null)}
									onClick={() => setHeart(h.id)}
								>
									<span className={s['heart-icon']}>{h.id ? <RelationshipHeart status={h.id} size={26} /> : '—'}</span>
									<span>
										<strong>{h.label}</strong>
										<span className="muted">{h.look}</span>
									</span>
								</button>
							))}
						</div>
					</section>

					{interests.length > 0 && (
						<section>
							<h2>{t("What you're into")}</h2>
							<p className="muted">{t("Helps us show you parties you'll like.")}</p>
							<div className={s.chips}>
								{interests.map((interest) => (
									<button
										key={interest.id}
										className="chip"
										aria-pressed={me.interest_ids.includes(interest.id)}
										onClick={() => toggleInterest(interest.id)}
									>
										{interest.name}
									</button>
								))}
							</div>
						</section>
					)}

					<section>
						<h2>{t('Look')}</h2>
						<div className={s.chips} role="radiogroup" aria-label={t('Theme')}>
							{themes().map((theme) => (
								<button key={theme.id} className="chip" role="radio" aria-checked={prefs.theme === theme.id} onClick={() => prefs.setTheme(theme.id)}>
									{theme.label}
								</button>
							))}
						</div>
						<h3 className="overline">{t('Distances in')}</h3>
						<div className={s.chips} role="radiogroup" aria-label={t('Distances in')}>
							<button className="chip" role="radio" aria-checked={!prefs.display.miles} onClick={() => prefs.setDisplay({ miles: false })}>
								{t('Kilometres')}
							</button>
							<button className="chip" role="radio" aria-checked={prefs.display.miles} onClick={() => prefs.setDisplay({ miles: true })}>
								{t('Miles')}
							</button>
						</div>
						<label className={s.toggle}>
							<span>
								<strong>{t('Hide like counts')}</strong>
								<span className="muted">{t("On other people's posts")}</span>
							</span>
							<input
								type="checkbox"
								role="switch"
								checked={prefs.display.hideLikeCounts}
								onChange={(e) => prefs.setDisplay({ hideLikeCounts: e.currentTarget.checked })}
							/>
						</label>
					</section>

					<section>
						<h2>{t('Language')}</h2>
						<label>
							<span className="visually-hidden">{t('Language')}</span>
							<select className="field" value={languageChoice()} onChange={(e) => setLanguage(e.target.value as LanguageChoice)}>
								<option value="system">{t('Same as device ({language})', { language: deviceLanguageName() })}</option>
								{LANGUAGES.map((l) => (
									<option key={l.code} value={l.code} lang={l.code}>
										{l.name}
									</option>
								))}
							</select>
						</label>
						<p className="muted">{t("Posts, comments and messages stay in the language they're written in.")}</p>
					</section>

					{settings && (
						<section>
							<h2>{t('Who can message you')}</h2>
							<div className={s.chips} role="radiogroup" aria-label={t('Who can message you')}>
								<button className="chip" role="radio" aria-checked={settings.messages_from === 'everyone'} onClick={() => setMessagesFrom('everyone')}>
									{t('Everyone')}
								</button>
								<button
									className="chip"
									role="radio"
									aria-checked={settings.messages_from === 'following'}
									onClick={() => setMessagesFrom('following')}
								>
									{t('People I follow')}
								</button>
							</div>
						</section>
					)}

					{settings && (
						<section>
							<h2>{t("Who sees the parties you're going to")}</h2>
							<div className={s.chips} role="radiogroup" aria-label={t("Who sees the parties you're going to")}>
								{(
									[
										['mutual', t('Friends')],
										['followers', t('All followers')],
										['nobody', t('Nobody')]
									] as const
								).map(([value, label]) => (
									<button
										key={value}
										className="chip"
										role="radio"
										aria-checked={(settings.rsvps_visible_to ?? 'mutual') === value}
										onClick={() => setRsvpsVisibleTo(value)}
									>
										{label}
									</button>
								))}
							</div>
							<p className="muted">
								{t("Friends are people you follow who follow you back. Hosts always see their own guest list, and strangers never see who's going.")}
							</p>
						</section>
					)}

					{config.posthogKey && (
						<section>
							<h2>{t('Privacy')}</h2>
							<label className={s.toggle}>
								<span>
									<strong>{t('Share usage stats')}</strong>
									<span className="muted">{t('Which pages and features get used, never what you post or say')}</span>
								</span>
								<input
									type="checkbox"
									role="switch"
									checked={sharing}
									onChange={(e) => {
										setSharing(e.currentTarget.checked);
										setShareUsage(e.currentTarget.checked);
									}}
								/>
							</label>
						</section>
					)}

					<section>
						<h2>{t('Your stuff')}</h2>
						<Link className={s.row} to="/saved">
							{t('Saved posts and parties')}
						</Link>
						<Link className={s.row} to="/safety">
							{t('How we keep you safe')}
						</Link>
						{blocked.length > 0 && (
							<>
								<h3 className="overline">{t('Blocked')}</h3>
								{blocked.map((person) => (
									<div key={person.id} className={`${s.row} ${s.person}`}>
										<Avatar person={person} size={32} />
										<span>{nameOf(person)}</span>
										<button className="btn outline" onClick={() => unblock(person)}>
											{t('Unblock')}
										</button>
									</div>
								))}
							</>
						)}
					</section>

					{me.is_moderator && (
						<section>
							<h2>{t('Moderation')}</h2>
							<Link className={s.row} to="/moderation">
								{t('Reports to review')}
							</Link>
							<Link className={s.row} to="/moderation/feedback">
								{t('Feedback from people')}
							</Link>
						</section>
					)}

					<section>
						<h2>{t('Help us improve')}</h2>
						<Link className={s.row} to="/feedback">
							{t('Send feedback')}
						</Link>
					</section>

					<section>
						<h2>{t('About')}</h2>
						<button type="button" className={s.row} onClick={() => walkthrough.start(true)}>
							{t('Show the app tour')}
						</button>
						<Link className={s.row} to="/legal/privacy">
							{t('Privacy policy')}
						</Link>
						<Link className={s.row} to="/legal/terms">
							{t('Terms')}
						</Link>
					</section>

					<section className={s.account}>
						<p className="muted">{t('Signed in as {account}', { account: session.current?.email ?? nameOf(me) })}</p>
						<button className="btn block" onClick={signOut}>
							{t('Sign out')}
						</button>
						<button className="btn block danger outline" onClick={() => setDeleting(true)}>
							{t('Delete account')}
						</button>
					</section>
				</div>
			)}

			<Sheet open={deleting} onClose={() => setDeleting(false)} title={t('Delete your account?')}>
				<form className={s.delete} onSubmit={deleteAccount}>
					<p className="muted">{t("Your profile, photos, parties and messages are deleted for good. This can't be undone.")}</p>
					<label>
						<span className="overline">{t('Why are you leaving? (optional)')}</span>
						<textarea className="field" rows={3} maxLength={2000} value={leavingReason} onChange={(e) => setLeavingReason(e.target.value)} />
					</label>
					<label>
						<span className="overline">{t('Type DELETE to confirm')}</span>
						<input className="field" autoCapitalize="characters" autoComplete="off" value={confirmText} onChange={(e) => setConfirmText(e.target.value)} />
					</label>
					<button className="btn block danger" disabled={confirmText.trim() !== 'DELETE' || deleteBusy}>
						{deleteBusy ? t('Deleting…') : t('Delete for good')}
					</button>
					<button type="button" className="btn block outline" onClick={() => setDeleting(false)}>
						{t('Keep my account')}
					</button>
				</form>
			</Sheet>
		</>
	);
}
