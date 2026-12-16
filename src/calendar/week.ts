import { dayKey, weekDays } from '../dates';
import type { RenderContext } from './Calendar';
import { markToday, renderItemList } from './items';

/** Seven columns when wide; CSS stacks the days when narrow. */
export function renderWeek(el: HTMLElement, ctx: RenderContext): void {
	for (const day of weekDays(ctx.date, ctx.firstDay)) {
		const key = dayKey(day);
		const column = el.createDiv('pc-week-day');
		if (key === dayKey(ctx.date)) column.setAttr('data-anchor', 'true');
		const header = column.createEl('button', {
			cls: 'pc-plain pc-week-header', attr: { 'aria-description': day.format('LL') },
		});
		header.dataset.focusKey = `day:${key}`;
		markToday(header, key, ctx);
		header.createSpan({ cls: 'pc-week-weekday', text: day.format('ddd') });
		header.createSpan({ cls: 'pc-week-number', text: day.format('D') });
		header.addEventListener('click', () => ctx.show('day', day));
		renderItemList(column, ctx.items(day), key, ctx);
	}
}
