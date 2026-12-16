import { setTooltip } from 'obsidian';
import type { Moment } from 'moment';
import type { CalendarItem } from '../noteSources';
import type { RenderContext } from './Calendar';

const MAX_TITLES_IN_TOOLTIP = 10;
/** Two rows of three. */
const MAX_DOTS = 6;

/** Lists notes by title, with any property lines underneath. `renderExtra` can add more under those. */
export function renderItemList(
	parent: HTMLElement, items: CalendarItem[], key: string, ctx: RenderContext,
	renderExtra?: (row: HTMLElement, item: CalendarItem) => void,
): void {
	const list = parent.createDiv('pc-items');
	for (const item of items) {
		const row = list.createDiv('pc-item');
		ctx.noteButton(row, item, `note:${key}:${item.file.path}`);
		for (const property of item.properties ?? []) {
			row.createDiv({ cls: 'pc-item-property', text: property });
		}
		renderExtra?.(row, item);
	}
}

/** One dot per note. The element is added even if there are none, so every day's number lines up. */
export function renderDots(parent: HTMLElement, noteCount: number): void {
	const dots = parent.createSpan('pc-dots');
	for (let i = 0; i < Math.min(noteCount, MAX_DOTS); i++) dots.createSpan('pc-dot');
}

/** Marks today with a class for the accent color and with `aria-current` for screen readers. */
export function markToday(el: HTMLElement, key: string, ctx: RenderContext): void {
	if (key !== ctx.today) return;
	el.addClass('is-today');
	el.setAttr('aria-current', 'date');
}

/**
 * Lists the day's note titles in a tooltip, and gives screen readers the full date.
 * Obsidian shows any `aria-label` as a tooltip, so the date goes in `aria-description` instead.
 */
export function describeDay(el: HTMLElement, day: Moment, items: CalendarItem[]): void {
	el.setAttr('aria-description', day.format('LL'));
	if (!items.length) return;
	const titles = items.slice(0, MAX_TITLES_IN_TOOLTIP).map((item) => item.title);
	const hidden = items.length - titles.length;
	if (hidden > 0) titles.push(`+${hidden} more`);
	setTooltip(el, titles.join('\n'), { classes: ['plain-calendar-tooltip'] });
}
