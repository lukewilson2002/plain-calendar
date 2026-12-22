import { dayKey, monthWeeks, weekdayNames } from '../dates';
import { moment } from '../moment';
import type { RenderContext } from './Calendar';
import { describeDay, markToday, renderDots } from './items';

/** Twelve small months. Days have a dot for each note; a month name opens Month view and a day opens Day view. */
export function renderYear(el: HTMLElement, ctx: RenderContext): void {
	const year = ctx.date.year();
	const weekdays = weekdayNames(ctx.firstDay, 'dd');
	for (let month = 0; month < 12; month++) {
		const first = moment([year, month, 1]);
		const box = el.createDiv('pc-year-month');
		box.toggleClass('is-current', dayKey(first).slice(0, 7) === ctx.today.slice(0, 7));
		if (month === ctx.date.month()) box.setAttr('data-anchor', 'true');
		const name = box.createEl('button', { cls: 'pc-plain pc-year-month-name', text: first.format('MMMM') });
		name.dataset.focusKey = `month:${month}`;
		name.addEventListener('click', () => ctx.show('month', first));

		const grid = box.createDiv('pc-year-grid');
		for (const weekday of weekdays) grid.createDiv({ cls: 'pc-year-weekday', text: weekday });
		for (const day of monthWeeks(year, month, ctx.firstDay).flat()) {
			if (day.month() !== month) {
				grid.createDiv();
				continue;
			}
			const key = dayKey(day);
			const items = ctx.items(day);
			const button = grid.createEl('button', { cls: 'pc-plain pc-year-day', text: day.format('D') });
			describeDay(button, day, items);
			button.dataset.focusKey = `day:${key}`;
			button.toggleClass('has-notes', items.length > 0);
			renderDots(button, items.length);
			markToday(button, key, ctx);
			button.addEventListener('click', () => ctx.show('day', day));
		}
	}
}
