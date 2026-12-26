import { useEffect, useState } from 'react';
import { ask } from '#lib/confirm.js';
import { useNavigate, useParams } from 'react-router';
import { api } from '#lib/api/client.js';
import type { Event } from '#lib/api/types.js';
import { toast } from '#lib/toast.js';
import { Empty } from '#lib/ui/Empty.js';
import { Spinner } from '#lib/ui/Spinner.js';
import { PageHeader } from './PageHeader.js';
import { PartyForm } from './PartyForm.js';
import { t } from '#lib/i18n/index.js';

/** Editing a party you host, with cancel and delete below the form. */
export default function EditEvent() {
	const id = useParams().id ?? '';
	const navigate = useNavigate();
	const [event, setEvent] = useState<Event | null>(null);
	const [error, setError] = useState<string | null>(null);

	useEffect(() => {
		api.event(id).then(setEvent, (e: unknown) => setError(e instanceof Error ? e.message : t('Something went wrong')));
	}, [id]);

	async function cancelParty() {
		if (!event || !(await ask(t('Cancel this party? Everyone going gets a notification.'), { confirm: t('Cancel party'), danger: true }))) return;
		try {
			await api.updateEvent(event.id, { status: 'cancelled' });
			toast.show(t('Party cancelled'));
			await navigate(`/e/${event.id}`, { replace: true });
		} catch (e) {
			toast.show(e instanceof Error ? e.message : t("Couldn't cancel it"));
		}
	}

	async function deleteParty() {
		if (!event || !(await ask(t('Delete this party for good? Its photos stay on their posts.'), { confirm: t('Delete party'), danger: true }))) return;
		try {
			await api.deleteEvent(event.id);
			toast.show(t('Party deleted'));
			await navigate('/me', { replace: true });
		} catch (e) {
			toast.show(e instanceof Error ? e.message : t("Couldn't delete it"));
		}
	}

	return (
		<>
			<title>{`${t('Edit party')} · Meetbry`}</title>
			<PageHeader title={t('Edit party')} back />
			{error ? (
				<Empty title={t("Couldn't open this party")}>{error}</Empty>
			) : !event ? (
				<Spinner />
			) : (
				<>
					<PartyForm editing={event} />
					<div style={{ display: 'grid', gap: 10, padding: '0 16px 32px' }}>
						{event.status === 'published' && (
							<button className="btn block outline" onClick={cancelParty}>
								{t('Cancel party')}
							</button>
						)}
						<button className="btn block danger outline" onClick={deleteParty}>
							{t('Delete party')}
						</button>
					</div>
				</>
			)}
		</>
	);
}
