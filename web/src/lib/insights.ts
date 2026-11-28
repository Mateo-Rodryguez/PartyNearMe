import type { Event, GuestSource, RsvpTiming } from '#lib/api/types.js';
import { localeTag, t } from '#lib/i18n/index.js';

/** Words for the insights screen, the same in the apps (docs/host-insights.md). */
const TIMING_LABEL: Record<RsvpTiming, () => string> = {
	over_3_weeks: () => t('3+ weeks before'),
	'1_3_weeks': () => t('1–3 weeks before'),
	'2_7_days': () => t('2–7 days before'),
	'1_2_days': () => t('The day before'),
	last_day: () => t('On the day')
};

const SOURCE_LABEL: Record<GuestSource, () => string> = {
	invite: () => t('Invited in chat'),
	for_you: () => t('For you'),
	nearby: () => t('Parties near them'),
	feed: () => t('Home feed'),
	profile: () => t('Your profile'),
	search: () => t('Search'),
	saved: () => t('Their saved parties'),
	other: () => t('A shared link or elsewhere')
};

export const timingLabel = (bucket: RsvpTiming) => TIMING_LABEL[bucket]();
export const sourceLabel = (source: GuestSource) => SOURCE_LABEL[source]();

/** "78%", written the language's way. */
export const percent = (rate: number) => new Intl.NumberFormat(localeTag(), { style: 'percent', maximumFractionDigits: 0 }).format(rate);

/** "+5 on your average", "2 below your average", or "Same as your average"; null with nothing to compare. */
export function versusAverage(value: number, average: number | null): string | null {
	if (average === null) return null;
	const diff = Math.round((value - average) * 10) / 10;
	if (Math.abs(diff) < 0.5) return t('Same as your average');
	const n = Math.abs(Math.round(diff));
	return diff > 0 ? t('+{n} on your average', { n }) : t('{n} below your average', { n });
}

/** How long before the start guests can say "I'm here", and how long a party without an end lasts. */
const EARLY_MS = 30 * 60 * 1000;
const DEFAULT_LENGTH_MS = 8 * 60 * 60 * 1000;

/** Whether to offer "I'm here": going, not yet checked in, and the party is on. The server checks the distance. */
export function canCheckIn(event: Event, me: string | null, now = Date.now()): boolean {
	if (event.status !== 'published' || event.my_rsvp !== 'going' || event.checked_in_by_me || event.organiser.id === me) {
		return false;
	}
	const start = Date.parse(event.starts_at);
	const end = event.ends_at ? Date.parse(event.ends_at) : start + DEFAULT_LENGTH_MS;
	return now >= start - EARLY_MS && now <= end;
}
