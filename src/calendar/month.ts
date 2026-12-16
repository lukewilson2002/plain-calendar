import type { Moment } from 'moment';
import { dayKey, monthWeeks, weekdayNames } from '../dates';
import type { CalendarItem } from '../noteSources';
import type { RenderContext } from './Calendar';
import { describeDay, markToday, renderDots, renderItemList, renderProperties } from './items';

const MAX_NOTES_IN_CELL = 3;
const MAX_LINES_IN_CELL = 4;

/**
 * Both layouts are drawn, and CSS shows one by the calendar's width.
 * Wide: each day lists its notes, and the day number opens Day view.
 * Narrow: each day shows a dot for each note, and tapping it lists that day's notes below the grid.
 */
export function renderMonth(el: HTMLElement, ctx: RenderContext): void {
	const header = el.createDiv('pc-weekdays');
	for (const name of weekdayNames(ctx.firstDay)) header.createDiv({ text: name });
	const grid = el.createDiv('pc-month-grid');
	for (const day of monthWeeks(ctx.date.year(), ctx.date.month(), ctx.firstDay).flat()) {
		renderCell(grid, day, ctx);
	}
	renderSelectedDay(el.createDiv('pc-month-selected'), ctx);
}

function renderCell(grid: HTMLElement, day: Moment, ctx: RenderContext): void {
	const key = dayKey(day);
	const items = ctx.items(day);
	const cell = grid.createDiv('pc-month-cell');
	cell.toggleClass('is-outside', day.month() !== ctx.date.month());

	const number = cell.createEl('button', { cls: 'pc-plain pc-day-number', text: day.format('D') });
	describeDay(number, day, items);
	number.dataset.focusKey = `day:${key}`;
	markToday(number, key, ctx);
	number.addEventListener('click', () => ctx.show('day', day));

	const list = cell.createDiv('pc-cell-items');
	const shown = notesThatFit(items);
	for (const item of items.slice(0, shown)) {
		const row = list.createDiv();
		ctx.noteButton(row, item, `note:${key}:${item.file.path}`);
		renderProperties(row, item.cellProperties);
	}
	const hidden = items.length - shown;
	if (hidden > 0) {
		const more = list.createEl('button', { cls: 'pc-plain pc-more', text: `+${hidden} more` });
		more.dataset.focusKey = `more:${key}`;
		more.addEventListener('click', () => ctx.show('day', day));
	}

	const select = cell.createEl('button', {
		cls: 'pc-plain pc-cell-select',
		attr: { 'aria-pressed': String(key === dayKey(ctx.date)) },
	});
	describeDay(select, day, items);
	select.dataset.focusKey = `select:${key}`;
	markToday(select, key, ctx);
	select.createSpan({ cls: 'pc-cell-number', text: day.format('D') });
	renderDots(select, items.length);
	select.addEventListener('click', () => ctx.select(day));
}

/** How many notes to list in a cell. Property lines leave room for fewer, but the first note always shows. */
function notesThatFit(items: CalendarItem[]): number {
	let lines = 0;
	const firstHidden = items.findIndex((item, index) => {
		lines += 1 + (item.cellProperties?.length ?? 0);
		return index > 0 && (index >= MAX_NOTES_IN_CELL || lines > MAX_LINES_IN_CELL);
	});
	return firstHidden === -1 ? items.length : firstHidden;
}

function renderSelectedDay(el: HTMLElement, ctx: RenderContext): void {
	const key = dayKey(ctx.date);
	const heading = el.createEl('button', { cls: 'pc-plain pc-selected-heading', text: ctx.date.format('dddd, LL') });
	heading.dataset.focusKey = 'selected-heading';
	heading.addEventListener('click', () => ctx.show('day', ctx.date));
	const items = ctx.items(ctx.date);
	if (items.length) renderItemList(el, items, key, ctx);
	else el.createDiv({ cls: 'pc-empty', text: 'No notes' });
}
