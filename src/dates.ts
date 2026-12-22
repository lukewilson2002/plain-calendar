import type { Moment } from 'moment';
import { moment } from './moment';

export type ViewMode = 'year' | 'month' | 'week' | 'day';

export const VIEW_MODES: readonly ViewMode[] = ['year', 'month', 'week', 'day'];

/**
 * A local-time `YYYY-MM-DD` string, used as the key for a day everywhere.
 * It avoids `format`, which writes other numerals in some languages, such as Arabic.
 */
export function dayKey(date: Moment): string {
	return dayKeyOfTime(date.valueOf());
}

/** Uses Date fields rather than Moment, because it runs for every note on every rebuild. */
export function dayKeyOfTime(timestamp: number): string {
	const date = new Date(timestamp);
	const pad = (value: number, length = 2) => String(value).padStart(length, '0');
	return `${pad(date.getFullYear(), 4)}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function startOfWeek(date: Moment, firstDay: number): Moment {
	const start = date.clone().startOf('day');
	return start.subtract((start.day() - firstDay + 7) % 7, 'days');
}

/** Moment adds days by calendar date, so a clock change never skips or repeats a day. */
export function weekDays(date: Moment, firstDay: number): Moment[] {
	const start = startOfWeek(date, firstDay);
	return [0, 1, 2, 3, 4, 5, 6].map((offset) => start.clone().add(offset, 'days'));
}

/** The weeks that cover a month, each with 7 days, including days from the months on either side. */
export function monthWeeks(year: number, month: number, firstDay: number): Moment[][] {
	const weeks: Moment[][] = [];
	let start = startOfWeek(moment([year, month, 1]), firstDay);
	do {
		weeks.push(weekDays(start, firstDay));
		start = start.clone().add(7, 'days');
	} while (start.month() === month);
	return weeks;
}

/** Weekday names in display order, such as "Mon" to "Sun" for the format `ddd`. */
export function weekdayNames(firstDay: number, format = 'ddd'): string[] {
	return weekDays(moment(), firstDay).map((day) => day.format(format));
}

export function stepDate(date: Moment, view: ViewMode, amount: number): Moment {
	return date.clone().add(amount, view);
}

/** If `short` is true, Day is abbreviated, such as "Wed, Dec 16, 2026", and Week leaves out the year. */
export function periodTitle(date: Moment, view: ViewMode, firstDay: number, short = false): string {
	switch (view) {
		case 'year':
			return date.format('YYYY');
		case 'month':
			return date.format('MMMM YYYY');
		case 'day':
			return date.format(short ? 'ddd, ll' : 'dddd, LL');
		case 'week': {
			const start = startOfWeek(date, firstDay);
			const end = start.clone().add(6, 'days');
			if (short) return `${start.format('MMM D')} – ${end.format('MMM D')}`;
			return start.year() === end.year()
				? `${start.format('MMM D')} – ${end.format('ll')}`
				: `${start.format('ll')} – ${end.format('ll')}`;
		}
	}
}

/**
 * Reads a date written as Bases gives it: `YYYY-MM-DD`, or a local date and time.
 * `time` and `label` are formatted for the user's language. Returns null if the text isn't a date.
 */
export function parseDateText(text: string): { day: string; time?: string; label: string } | null {
	const date = moment(text, ['YYYY-MM-DD', 'YYYY-MM-DDTHH:mm:ss', 'YYYY-MM-DDTHH:mm'], true);
	if (!date.isValid()) return null;
	const day = dayKey(date);
	const label = date.format('ll');
	if (!text.includes('T')) return { day, label };
	const time = date.format('LT');
	return { day, time, label: `${label}, ${time}` };
}
