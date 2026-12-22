import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Moment } from 'moment';
import { dayKey, dayKeyOfTime, monthWeeks, parseDateText, periodTitle, startOfWeek, stepDate, weekDays } from '../src/dates';
import { moment } from '../src/moment';

const keys = (days: Moment[]) => days.map(dayKey);

test('runs in a time zone with clock changes', () => {
	assert.equal(process.env.TZ, 'America/New_York');
});

test('month grid starting on Sunday', () => {
	const weeks = monthWeeks(2026, 11, 0);
	assert.equal(weeks.length, 5);
	assert.deepEqual(keys(weeks[0] ?? []), ['2026-11-29', '2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05']);
	assert.equal(dayKey(weeks.at(-1)?.at(-1) ?? moment.invalid()), '2027-01-02');
});

test('month grid starting on Monday', () => {
	const weeks = monthWeeks(2026, 11, 1);
	assert.deepEqual(keys(weeks[0] ?? []).slice(0, 2), ['2026-11-30', '2026-12-01']);
	assert.equal(dayKey(weeks.at(-1)?.at(-1) ?? moment.invalid()), '2027-01-03');
});

test('a month that fits exactly in four weeks', () => {
	const weeks = monthWeeks(2026, 1, 0);
	assert.equal(weeks.length, 4);
	assert.equal(dayKey(weeks[0]?.[0] ?? moment.invalid()), '2026-02-01');
});

test('leap years', () => {
	const days = monthWeeks(2028, 1, 1).flat().filter((day) => day.month() === 1);
	assert.equal(days.length, 29);
	assert.equal(monthWeeks(2027, 1, 1).flat().filter((day) => day.month() === 1).length, 28);
});

test('weeks across a year boundary', () => {
	assert.deepEqual(keys(weekDays(moment([2026, 11, 31]), 1)), [
		'2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02', '2027-01-03',
	]);
	assert.equal(dayKey(stepDate(moment([2026, 11, 31]), 'day', 1)), '2027-01-01');
	assert.equal(dayKey(stepDate(moment([2027, 0, 1]), 'week', -1)), '2026-12-25');
});

test('every day appears once across clock changes', () => {
	for (const month of [2, 10]) {
		const days = monthWeeks(2026, month, 0).flat();
		const unique = new Set(keys(days));
		assert.equal(unique.size, days.length);
		days.forEach((day, index) => {
			assert.equal(day.hour(), 0);
			if (index > 0) assert.equal(day.diff(days[index - 1] ?? day, 'days'), 1);
		});
	}
});

test('start of week', () => {
	assert.equal(dayKey(startOfWeek(moment([2026, 11, 16, 15]), 0)), '2026-12-13');
	assert.equal(dayKey(startOfWeek(moment([2026, 11, 13]), 1)), '2026-12-07');
	assert.equal(dayKey(startOfWeek(moment([2026, 11, 13]), 6)), '2026-12-12');
});

test('stepping by month keeps a valid day', () => {
	assert.equal(dayKey(stepDate(moment([2026, 0, 31]), 'month', 1)), '2026-02-28');
	assert.equal(dayKey(stepDate(moment([2026, 11, 16]), 'year', -1)), '2025-12-16');
});

test('timestamps map to their local day', () => {
	assert.equal(dayKeyOfTime(new Date(2026, 2, 8, 0, 30).getTime()), '2026-03-08');
	assert.equal(dayKeyOfTime(new Date(2026, 11, 31, 23, 59).getTime()), '2026-12-31');
	assert.equal(dayKeyOfTime(moment([2026, 10, 1, 1, 30]).valueOf()), '2026-11-01');
});

test('period titles', () => {
	const day = moment([2026, 11, 16]);
	assert.equal(periodTitle(day, 'year', 0), '2026');
	assert.equal(periodTitle(day, 'month', 0), 'December 2026');
	assert.equal(periodTitle(day, 'week', 0), 'Dec 13 – Dec 19, 2026');
	assert.equal(periodTitle(day, 'week', 0, true), 'Dec 13 – Dec 19');
	assert.equal(periodTitle(moment([2026, 11, 31]), 'week', 1), 'Dec 28, 2026 – Jan 3, 2027');
	assert.equal(periodTitle(day, 'day', 0), 'Wednesday, December 16, 2026');
	assert.equal(periodTitle(day, 'day', 0, true), 'Wed, Dec 16, 2026');
});

test('day keys use the same digits in every language', () => {
	moment.defineLocale('test-numerals', { postformat: (text: string) => text.replace(/\d/g, '#') });
	moment.locale('en');
	const day = moment([2026, 11, 8]).locale('test-numerals');
	assert.equal(day.format('YYYY-MM-DD'), '####-##-##');
	assert.equal(dayKey(day), '2026-12-08');
});

test('dates and times as Obsidian writes them', () => {
	assert.deepEqual(parseDateText('2026-12-20'), { day: '2026-12-20', label: 'Dec 20, 2026' });
	assert.deepEqual(parseDateText('2026-12-08T14:30:00'), { day: '2026-12-08', time: '2:30 PM', label: 'Dec 8, 2026, 2:30 PM' });
	assert.deepEqual(parseDateText('2026-12-08T23:30'), { day: '2026-12-08', time: '11:30 PM', label: 'Dec 8, 2026, 11:30 PM' });
	assert.equal(parseDateText('next spring'), null);
	assert.equal(parseDateText('null'), null);
	assert.equal(parseDateText('2026-02-30'), null);
});
