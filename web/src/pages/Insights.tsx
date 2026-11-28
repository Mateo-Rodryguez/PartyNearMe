import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router';
import { api } from '#lib/api/client.js';
import type { Event as Party, Insights as Data } from '#lib/api/types.js';
import { clockTime, dayLabel, eventTime } from '#lib/format.js';
import { t, tc, tj } from '#lib/i18n/index.js';
import { percent, sourceLabel, timingLabel, versusAverage } from '#lib/insights.js';
import { Empty } from '#lib/ui/Empty.js';
import { Spinner } from '#lib/ui/Spinner.js';
import { PageHeader } from './PageHeader.js';
import s from './Insights.module.css';

/** How a party did, for its host (docs/host-insights.md). Counts only, never who did what. */
export default function Insights() {
	const id = useParams().id ?? '';
	const [data, setData] = useState<Data | null>(null);
	const [party, setParty] = useState<Party | null>(null);
	const [error, setError] = useState<string | null>(null);

	useEffect(() => {
		Promise.all([api.insights(id), api.event(id)]).then(
			([insights, event]) => {
				setData(insights);
				setParty(event);
			},
			(e: unknown) => setError(e instanceof Error ? e.message : t('Something went wrong'))
		);
	}, [id]);

	return (
		<>
			<title>{t('Insights · Meetbry')}</title>
			<PageHeader title={t('Insights')} back />
			{error ? (
				<Empty title={t("Couldn't load the insights")}>{error}</Empty>
			) : !data || !party ? (
				<Spinner />
			) : (
				<Body data={data} party={party} />
			)}
		</>
	);
}

function Body({ data, party }: { data: Data; party: Party }) {
	const { summary, pro } = data;
	const avg = pro?.previous;
	return (
		<div className={s.page}>
			<div>
				<p className="overline">{eventTime(party.starts_at)}</p>
				<h2>{party.title}</h2>
			</div>

			<section className={s.tiles} aria-label={t('Summary')}>
				<Tile label={tc('count', 'Going')} value={summary.going} note={avg && versusAverage(summary.going, avg.avg_going)} />
				<Tile
					label={t('Checked in')}
					value={summary.checked_in}
					note={data.started ? avg && versusAverage(summary.checked_in, avg.avg_checked_in) : t('Once the party starts')}
				/>
				<Tile
					label={t('Showed up')}
					value={summary.show_up_rate === null ? '–' : percent(summary.show_up_rate)}
					note={summary.show_up_rate === null ? (data.started ? t('Nobody going yet') : t('Once the party starts')) : t('of people going')}
				/>
				<Tile label={t('Opened by')} value={summary.opened_by} note={avg && versusAverage(summary.opened_by, avg.avg_opened_by)} />
			</section>

			<section className={s.card}>
				<h3>{t('Reach')}</h3>
				<dl className={s.facts}>
					<Fact label={t('Saw it in a list')} value={summary.seen_by} />
					<Fact label={tc('count', 'Interested')} value={summary.interested} />
					{party.is_private && <Fact label={t('Waiting for approval')} value={summary.requested} />}
					<Fact label={t('Saved it')} value={summary.saves} />
					<Fact label={t('Shared from the app')} value={summary.shares} />
					<Fact label={t('Share link opens')} value={summary.link_opens} />
					<Fact label={t('Chat invites sent')} value={summary.invites_sent} />
				</dl>
			</section>

			{!data.started && summary.checked_in === 0 && (
				<p className={`muted ${s.hint}`}>
					{tj("Tick guests off on the {list} as they arrive, or they can tap “I'm here” at the party. That's how show-ups and arrival times are counted.", {
						list: <Link to={`/e/${party.id}/guests`}>{t('guest list')}</Link>
					})}
				</p>
			)}

			{pro && (
				<>
					<section className={s.card}>
						<h3>{t('How guests found it')}</h3>
						{pro.sources.length ? (
							<Bars
								rows={pro.sources.map((r) => ({
									label: sourceLabel(r.source),
									value: r.guests
								}))}
							/>
						) : (
							<p className="muted">{t("Once people say they're going, you'll see where they came across your party.")}</p>
						)}
						{summary.going > 0 && (
							<p className={s.note}>
								{pro.repeat_guests > 0
									? t('{repeat} of {going} going came to one of your earlier parties.', { repeat: pro.repeat_guests, going: summary.going })
									: t('Everyone going is new to your parties.')}
							</p>
						)}
					</section>

					<section className={s.card}>
						<h3>{t('When people said yes')}</h3>
						{summary.going ? (
							<Bars
								rows={pro.rsvp_timing.map((r) => ({
									label: timingLabel(r.bucket),
									value: r.going
								}))}
							/>
						) : (
							<p className="muted">{t("No one's going yet.")}</p>
						)}
					</section>

					<section className={s.card}>
						<h3>{t('Arrivals')}</h3>
						{pro.arrivals.length ? (
							<>
								{pro.peak_arrival && (
									<p className={s.note}>
										{tj('Busiest from {from} to {to}', {
											from: <strong>{clockTime(pro.peak_arrival)}</strong>,
											to: <strong>{clockTime(new Date(Date.parse(pro.peak_arrival) + 30 * 60 * 1000).toISOString())}</strong>
										})}
									</p>
								)}
								<Bars
									rows={pro.arrivals.map((r) => ({
										label: clockTime(r.at),
										value: r.count
									}))}
								/>
							</>
						) : (
							<p className="muted">{t('No check-ins yet.')}</p>
						)}
					</section>

					{pro.previous.events.length > 0 && (
						<section className={s.card}>
							<h3>{t('Your last parties')}</h3>
							<div className={s.scroll}>
								<table>
									<thead>
										<tr>
											<th scope="col">{t('Party')}</th>
											<th scope="col">{tc('count', 'Going')}</th>
											<th scope="col">{t('Checked in')}</th>
											<th scope="col">{t('Opened by')}</th>
										</tr>
									</thead>
									<tbody>
										<tr className={s.current}>
											<th scope="row">{t('This one')}</th>
											<td>{summary.going}</td>
											<td>{summary.checked_in}</td>
											<td>{summary.opened_by}</td>
										</tr>
										{pro.previous.events.map((p) => (
											<tr key={p.id}>
												<th scope="row">
													<Link to={`/e/${p.id}/insights`}>{p.title}</Link>
													<span className="muted"> · {dayLabel(p.starts_at)}</span>
												</th>
												<td>{p.going}</td>
												<td>{p.checked_in}</td>
												<td>{p.opened_by}</td>
											</tr>
										))}
									</tbody>
								</table>
							</div>
						</section>
					)}
				</>
			)}

			<p className={`muted ${s.small}`}>{t('Counts only: insights never show who did what.')}</p>
		</div>
	);
}

function Tile({ label, value, note }: { label: string; value: number | string; note?: string | null }) {
	return (
		<div className={s.tile}>
			<span className={s.value}>{value}</span>
			<span className={s.label}>{label}</span>
			{note && <span className={s.tileNote}>{note}</span>}
		</div>
	);
}

function Fact({ label, value }: { label: string; value: number }) {
	return (
		<div>
			<dt>{label}</dt>
			<dd>{value}</dd>
		</div>
	);
}

/** One series of horizontal bars, values labelled, longest bar = the biggest value. */
function Bars({ rows }: { rows: { label: string; value: number }[] }) {
	const max = Math.max(1, ...rows.map((r) => r.value));
	return (
		<ul className={s.bars}>
			{rows.map((r, i) => (
				<li key={`${r.label}-${i}`} title={`${r.label}: ${r.value}`}>
					<span className={s.barLabel}>{r.label}</span>
					<span className={s.track}>{r.value > 0 && <span className={s.bar} style={{ width: `${(100 * r.value) / max}%` }} />}</span>
					<span className={s.barValue}>{r.value}</span>
				</li>
			))}
		</ul>
	);
}
