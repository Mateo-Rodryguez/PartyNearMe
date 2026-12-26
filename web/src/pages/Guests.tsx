import { useEffect, useState } from 'react';
import { ask } from '#lib/confirm.js';
import { Link, useParams } from 'react-router';
import { api } from '#lib/api/client.js';
import type { Guest, GuestList, Person } from '#lib/api/types.js';
import { nameOf } from '#lib/format.js';
import { t } from '#lib/i18n/index.js';
import { toast } from '#lib/toast.js';
import { Avatar } from '#lib/ui/Avatar.js';
import { Empty } from '#lib/ui/Empty.js';
import { Spinner } from '#lib/ui/Spinner.js';
import { PageHeader } from './PageHeader.js';
import s from './Guests.module.css';

/** A party's guest list: approve or decline requests, tick guests off at the door, remove or block guests. */
export default function Guests() {
	const id = useParams().id ?? '';
	const [list, setList] = useState<GuestList | null>(null);
	const [error, setError] = useState<string | null>(null);

	useEffect(() => {
		api.guests(id).then(setList, (e: unknown) => setError(e instanceof Error ? e.message : 'Something went wrong'));
	}, [id]);

	async function approve(person: Person) {
		try {
			await api.approveGuest(id, person.id);
			setList((l) => l && { requested: l.requested.filter((p) => p.id !== person.id), going: [{ ...person, checked_in: false }, ...l.going] });
		} catch {
			toast.show("Couldn't approve them");
		}
	}

	async function setArrived(person: Guest, arrived: boolean) {
		const mark = (on: boolean) =>
			setList((l) => l && { ...l, going: l.going.map((p) => (p.id === person.id ? { ...p, checked_in: on } : p)) });
		mark(arrived);
		try {
			await api.setGuestCheckIn(id, person.id, arrived);
		} catch (e) {
			mark(!arrived);
			toast.show(e instanceof Error ? e.message : t("Couldn't do that"));
		}
	}

	async function remove(person: Person, request: boolean) {
		if (!list || (!request && !(await ask(`Take ${nameOf(person)} off the guest list?`, { confirm: t('Remove'), danger: true })))) return;
		try {
			await api.removeGuest(id, person.id);
			setList(
				(l) => l && { requested: l.requested.filter((p) => p.id !== person.id), going: l.going.filter((p) => p.id !== person.id) }
			);
		} catch {
			toast.show("Couldn't do that");
		}
	}

	async function block(person: Person) {
		const ok = await ask(
			t("Block {name}? They come off this list and can't see your parties, RSVP to them, follow you or message you. They aren't told.", { name: nameOf(person) }),
			{ confirm: t('Block'), danger: true }
		);
		if (!ok) return;
		try {
			await api.block(person.id, true);
			setList(
				(l) => l && { requested: l.requested.filter((p) => p.id !== person.id), going: l.going.filter((p) => p.id !== person.id) }
			);
			toast.show(t('{name} is blocked', { name: nameOf(person) }));
		} catch {
			toast.show(t("Couldn't block them"));
		}
	}

	const blockButton = (person: Person) => (
		<button className="btn outline danger" onClick={() => block(person)} aria-label={t('Block {name}', { name: nameOf(person) })}>
			{t('Block')}
		</button>
	);

	const who = (person: Person) => (
		<Link to={`/u/${person.id}`}>
			<Avatar person={person} size={40} /> <span>{nameOf(person)}</span>
		</Link>
	);

	return (
		<>
			<title>Guest list · Meetbry</title>
			<PageHeader title="Guest list" back />
			{error ? (
				<Empty title="Couldn't load the guest list">{error}</Empty>
			) : !list ? (
				<Spinner />
			) : (
				<>
					{list.requested.length > 0 && (
						<section className={s.section}>
						<h2>Asked to come ({list.requested.length})</h2>
						{list.requested.length ? (
							list.requested.map((person) => (
								<div key={person.id} className={s.row}>
									{who(person)}
									{blockButton(person)}
									<button className="btn" onClick={() => remove(person, true)}>
										Decline
									</button>
									<button className="btn primary" onClick={() => approve(person)}>
										Approve
									</button>
								</div>
							))
						) : (
							<p className="muted">No one's waiting.</p>
						)}
						</section>
					)}
					<section className={s.section}>
						<h2>
							Going ({list.going.length})
							{list.going.length > 0 && (
								<span className={`muted ${s.arrived}`}> · {t('{n} here', { n: list.going.filter((p) => p.checked_in).length })}</span>
							)}
						</h2>
						{list.going.length > 0 && <p className="muted">{t('Tick people off as they arrive, for your insights.')}</p>}
						{list.going.length ? (
							list.going.map((person) => (
								<div key={person.id} className={s.row}>
									{who(person)}
									<button
										className={`btn ${person.checked_in ? 'primary' : 'outline'}`}
										aria-pressed={!!person.checked_in}
										onClick={() => setArrived(person, !person.checked_in)}
									>
										{person.checked_in ? t('Here') : t('Arrived?')}
									</button>
									{blockButton(person)}
									<button className="btn outline" onClick={() => remove(person, false)}>
										Remove
									</button>
								</div>
							))
						) : (
							<p className="muted">No guests yet.</p>
						)}
					</section>
				</>
			)}
		</>
	);
}
