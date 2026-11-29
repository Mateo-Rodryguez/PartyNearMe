import { useEffect, useState } from 'react';
import { api } from '#lib/api/client.js';
import type { VisitStats as Stats } from '#lib/api/types.js';
import s from './RecommendationStats.module.css';

/**
 * Every visit to the website and the apps, all time and per day
 * (docs/analytics.md, "Visits"). Counts only; nobody's activity.
 */
const platformName: Record<string, string> = { web: 'Website', android: 'Android', ios: 'iPhone' };
const PLATFORMS = ['web', 'android', 'ios'] as const;
const n = (value: number) => value.toLocaleString('en-GB');

export function VisitStats() {
	const [stats, setStats] = useState<Stats | null>(null);
	const [error, setError] = useState<string | null>(null);

	useEffect(() => {
		api.visitStats(14).then(setStats, (e: unknown) => setError(e instanceof Error ? e.message : 'Something went wrong'));
	}, []);

	// The daily rows side by side: one line per day, one column per platform.
	const days = stats ? [...new Set(stats.by_day.map((d) => d.day))] : [];
	const on = (day: string, platform: string) => stats?.by_day.find((d) => d.day === day && d.platform === platform)?.visits ?? 0;

	return (
		<section className={s.stats}>
			<div className={s.head}>
				<h2>Visits</h2>
			</div>
			<p className={`muted ${s.small}`}>
				Every time the website or an app was opened, or opened again after 30+ minutes away, signed in or not. A count per day only; it
				doesn't know who.
			</p>
			{error && !stats ? (
				<p className={`muted ${s.small}`}>{error}</p>
			) : (
				stats && (
					<>
						<h3>
							All time: {n(stats.total)}
							{stats.since && <span className="muted"> since {stats.since}</span>}
						</h3>
						<div className={s.scroll}>
							<table>
								<thead>
									<tr>
										<th scope="col"></th>
										<th scope="col">Visits</th>
										<th scope="col">Signed in</th>
										<th scope="col">Not signed in</th>
									</tr>
								</thead>
								<tbody>
									{stats.by_platform.map((p) => (
										<tr key={p.platform}>
											<th scope="row">{platformName[p.platform] ?? p.platform}</th>
											<td>{n(p.visits)}</td>
											<td>{n(p.signed_in)}</td>
											<td>{n(p.visits - p.signed_in)}</td>
										</tr>
									))}
								</tbody>
							</table>
						</div>
						<h3>Last 14 days</h3>
						{days.length ? (
							<div className={s.scroll}>
								<table>
									<thead>
										<tr>
											<th scope="col"></th>
											{PLATFORMS.map((p) => (
												<th key={p} scope="col">
													{platformName[p]}
												</th>
											))}
										</tr>
									</thead>
									<tbody>
										{days.map((day) => (
											<tr key={day}>
												<th scope="row">{day}</th>
												{PLATFORMS.map((p) => (
													<td key={p}>{n(on(day, p))}</td>
												))}
											</tr>
										))}
									</tbody>
								</table>
							</div>
						) : (
							<p className={`muted ${s.small}`}>Nothing yet.</p>
						)}
					</>
				)
			)}
		</section>
	);
}
