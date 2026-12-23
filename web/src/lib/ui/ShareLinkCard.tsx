import { lazy, Suspense, useState } from 'react';
import { Link } from 'react-router';
import { analytics } from '#lib/analytics.js';
import { api } from '#lib/api/client.js';
import type { Event } from '#lib/api/types.js';
import { inviteLink, share } from '#lib/share.js';
import { toast } from '#lib/toast.js';
import { Icon } from './Icon.js';
import { t } from '#lib/i18n/index.js';
import { StorySheet } from './StorySheet.js';
import s from './ShareLinkCard.module.css';

// The QR library only loads when the host asks for the code.
const Qr = lazy(() => import('./QrCode.js').then((m) => ({ default: m.QrCode })));

/**
 * The host's share link: copy or share it, show a QR code for the door, make a
 * new one if it travelled too far, or turn it off. Says plainly what people
 * with the link see.
 */
export function ShareLinkCard({ event, onChange }: { event: Event; onChange: (token: string | null) => void }) {
	const [qr, setQr] = useState(false);
	const [story, setStory] = useState(false);
	const [busy, setBusy] = useState(false);
	const token = event.share_token ?? null;
	const link = token ? inviteLink(token) : null;

	async function change(kind: 'renew' | 'off') {
		const ask =
			kind === 'renew'
				? t('Make a new link? The old link and its QR code stop working straight away.')
				: t('Turn the link off? Anyone who has it, or its QR code, will see that it no longer works.');
		if (token && !confirm(ask)) return;
		setBusy(true);
		try {
			const r = kind === 'renew' ? await api.renewShareLink(event.id) : await api.turnOffShareLink(event.id);
			onChange(r.share_token);
			analytics.capture('share_link_changed', { action: kind });
			toast.show(kind === 'renew' ? t('New link ready') : t('Link turned off'));
		} catch (e) {
			toast.show(e instanceof Error ? e.message : t("Couldn't change the link"));
		} finally {
			setBusy(false);
		}
	}

	async function send() {
		if (!link) return;
		const result = await share(`${event.title} on Meetbry`, link, { eventId: event.id });
		if (result) analytics.capture('link_shared', { kind: 'party' });
		if (result === 'copied') toast.show(t('Link copied'));
	}

	return (
		<section className={s.card} aria-labelledby="share-link-title">
			<h2 id="share-link-title">{t('Invite link')}</h2>
			{link ? (
				<>
					<p className={s.link}>{link.replace('https://', '')}</p>
					<div className={s.actions}>
						<button className="btn primary" onClick={send}>
							<Icon name="share" size={18} /> {t('Share link')}
						</button>
						<button className="btn outline" onClick={() => setQr((v) => !v)} aria-expanded={qr}>
							{qr ? t('Hide QR code') : t('QR code for the door')}
						</button>
					</div>
					{qr && (
						<div className={s.qr}>
							<Suspense fallback={<div style={{ width: 220, height: 220 }} />}>
								<Qr text={link} label={t('QR code for {title}', { title: event.title })} />
							</Suspense>
							<p className="muted">{t('Print it or show it on your phone. It opens the same page as the link.')}</p>
						</div>
					)}
					<div className={s.actions}>
						<Link className="btn outline" to={`/e/${event.id}/poster`}>
							<Icon name="print" size={18} /> {t('Poster to print')}
						</Link>
						<button className="btn outline" onClick={() => setStory(true)}>
							{t('Story picture')}
						</button>
					</div>
					<StorySheet event={event} link={link} open={story} onClose={() => setStory(false)} />
					<Link className={s.guide} to="/hosts">
						{t('Tips for getting guests')}
					</Link>
				</>
			) : (
				<p className="muted">{t('The link is off. Nobody can open the party from an old link or QR code.')}</p>
			)}
			<p className={`muted ${s.note}`}>
				{event.is_private
					? t('Anyone with the link sees the title, time, cover, your name, the rough area and how many are going. They never see who is going, and only guests you approve see where it is.')
					: t('Anyone with the link sees the title, time, cover, your name, where it is (with directions) and how many are going. They never see who is going.')}
			</p>
			<div className={s.actions}>
				<button className="btn outline" disabled={busy} onClick={() => change('renew')}>
					{token ? t('Make a new link') : t('Turn the link on')}
				</button>
				{token && (
					<button className="btn outline danger" disabled={busy} onClick={() => change('off')}>
						{t('Turn off')}
					</button>
				)}
			</div>
		</section>
	);
}
