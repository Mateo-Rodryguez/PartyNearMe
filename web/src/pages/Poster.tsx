import { useEffect, useState } from 'react';
import { Link, Navigate, useParams } from 'react-router';
import { analytics } from '#lib/analytics.js';
import { api } from '#lib/api/client.js';
import type { Event } from '#lib/api/types.js';
import { coverFor, eventTime, nameOf } from '#lib/format.js';
import { t } from '#lib/i18n/index.js';
import { session } from '#lib/session.js';
import { partyLink } from '#lib/share.js';
import { useStore } from '#lib/store.js';
import { Icon } from '#lib/ui/Icon.js';
import { QrCode } from '#lib/ui/QrCode.js';
import { Spinner } from '#lib/ui/Spinner.js';
import s from './Poster.module.css';

/**
 * A printable A4 poster for a party: cover, title, time and a big QR code that
 * opens its invite link. Print it, or save it as a PDF from the print dialog.
 * Always black on white paper, whatever the app's theme.
 */
export default function Poster() {
	useStore(session);
	const id = useParams().id ?? '';
	const [event, setEvent] = useState<Event | null>(null);
	const [error, setError] = useState<string | null>(null);

	useEffect(() => {
		if (!session.current) return;
		api.event(id).then(setEvent, (e: unknown) => setError(e instanceof Error ? e.message : t('Something went wrong')));
	}, [id]);

	if (!session.current) return <Navigate to={`/signin?next=${encodeURIComponent(`/e/${id}/poster`)}`} replace />;

	function print() {
		analytics.capture('host_material_made', { kind: 'poster', action: 'printed' });
		window.print();
	}

	const link = event ? partyLink(event) : '';
	return (
		<main className={s.page}>
			<title>{`${t('Poster')} · ${event?.title ?? 'Meetbry'}`}</title>
			<div className={s.toolbar}>
				<Link className="btn" to={`/e/${id}`}>
					{t('Back')}
				</Link>
				<button className="btn primary" onClick={print} disabled={!event}>
					<Icon name="print" size={18} /> {t('Print or save as PDF')}
				</button>
			</div>
			{error ? (
				<p className="muted">{error}</p>
			) : !event ? (
				<Spinner />
			) : (
				<article className={s.sheet}>
					<div className={s.cover} style={{ background: event.cover_url ? undefined : coverFor(event.title) }}>
						{event.cover_url && <img src={event.cover_url} alt="" />}
					</div>
					<p className={s.overline}>{event.is_private ? t('Private party') : t("You're invited")}</p>
					<h1 className={s.title}>{event.title}</h1>
					<p className={s.when}>{eventTime(event.starts_at)}</p>
					<p className={s.host}>{t('Hosted by {name}', { name: nameOf(event.organiser) })}</p>
					<div className={s.scan}>
						<QrCode text={link} label={t('QR code for {title}', { title: event.title })} px={260} />
						<div>
							<p className={s.cta}>{event.is_private ? t('Scan to ask to join') : t('Scan to RSVP')}</p>
							<p>{t('Point your phone camera at the code. No app needed.')}</p>
							<p className={s.link}>{link.replace('https://', '')}</p>
						</div>
					</div>
					<footer className={s.footer}>
						<img src="/icon.svg" alt="" width="28" height="28" />
						<strong>Meetbry</strong>
					</footer>
				</article>
			)}
		</main>
	);
}
