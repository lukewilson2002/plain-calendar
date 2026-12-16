import { BasesView, DateValue, ListValue, NullValue } from 'obsidian';
import type { BasesPropertyId, QueryController, Value } from 'obsidian';
import { Calendar, VIEW_LABELS } from './calendar/Calendar';
import { VIEW_MODES, dayKey, parseDateText } from './dates';
import type { ViewMode } from './dates';
import type { DayItems } from './noteSources';
import { VIEW_TYPE_CALENDAR } from './CalendarTab';
import { firstDayOfWeek } from './settings';
import type PlainCalendarPlugin from './main';

const DEFAULT_DATE_PROPERTY: BasesPropertyId = 'file.ctime';

/** Adds "Calendar" to the layouts in a Base. If Bases is turned off, this does nothing. */
export function registerCalendarBasesView(plugin: PlainCalendarPlugin): void {
	plugin.registerBasesView(VIEW_TYPE_CALENDAR, {
		name: 'Calendar',
		icon: 'calendar-days',
		factory: (controller, containerEl) => new CalendarBasesView(controller, containerEl, plugin),
		options: () => [
			{ type: 'property', key: 'dateProperty', displayName: 'Date property', default: DEFAULT_DATE_PROPERTY },
			{ type: 'dropdown', key: 'startView', displayName: 'Starting view', default: 'month', options: VIEW_LABELS },
		],
	});
}

/**
 * Shows a Base's notes on the calendar, using the Base's own filters and sort order.
 * Changing view inside the calendar doesn't change the .base file; "Starting view" only sets where it opens.
 */
class CalendarBasesView extends BasesView {
	type = VIEW_TYPE_CALENDAR;
	private calendar: Calendar;
	private startedFor = '';

	constructor(controller: QueryController, containerEl: HTMLElement, plugin: PlainCalendarPlugin) {
		super(controller);
		this.calendar = this.addChild(new Calendar(containerEl.createDiv('plain-calendar-bases'), {
			app: this.app,
			hoverSource: VIEW_TYPE_CALENDAR,
			view: 'month',
			firstDayOfWeek: () => firstDayOfWeek(plugin.settings.firstDayOfWeek),
		}));
		plugin.basesCalendars.add(this.calendar);
		this.register(() => plugin.basesCalendars.delete(this.calendar));
		// The toolbar sits beside the view's own element.
		const baseEl = containerEl.parentElement;
		if (baseEl) this.registerDomEvent(baseEl, 'click', (evt) => this.onToolbarClick(evt), { capture: true });
	}

	onDataUpdated(): void {
		this.applyStartView();
		const { items, undated } = this.collectItems();
		const notice = undated === 1 ? '1 note has no date' : undated ? `${undated} notes have no date` : '';
		this.calendar.setItems(items, notice);
	}

	/**
	 * Obsidian keeps this object when someone switches between two calendar views of the same Base.
	 * The starting view is applied again if the Base's view or its "Starting view" option changes.
	 */
	private applyStartView(): void {
		const option = this.config.get('startView') as ViewMode;
		const startView = VIEW_MODES.includes(option) ? option : 'month';
		const startedFor = `${startView} ${this.config.name}`;
		if (startedFor === this.startedFor) return;
		this.startedFor = startedFor;
		this.calendar.setView(startView);
	}

	/**
	 * Within a day, notes are in the Base's order: by group, then by its sort.
	 * A note with a list of dates appears on each of them.
	 * The title is always shown, so it is left out of the properties.
	 * The date property only adds its time, since the day is already clear.
	 * Lists always show that time, but Month's grid shows it only if the date property is switched on.
	 */
	private collectItems(): { items: DayItems; undated: number } {
		const dateProperty = this.dateProperty();
		const order = this.config.getOrder();
		const propertyIds = order.filter((id) => id !== 'file.name' && id !== dateProperty);
		const showTimeInCells = order.includes(dateProperty);
		const groups = this.data.groupedData;
		const grouped = groups.some((group) => group.hasKey());
		const items: DayItems = new Map();
		let undated = 0;
		for (const group of groups) {
			const name = grouped ? valueText(group.key ?? null) || 'None' : undefined;
			for (const entry of group.entries) {
				const days = entryDays(entry.getValue(dateProperty));
				if (!days.size) undated++;
				const texts = propertyIds.map((id) => valueText(entry.getValue(id))).filter((text) => text !== '');
				for (const [day, times] of days) {
					const list = items.get(day) ?? [];
					items.set(day, list);
					const properties = [...times, ...texts];
					list.push({
						file: entry.file, title: entry.file.basename, group: name,
						properties, cellProperties: showTimeInCells ? properties : texts,
					});
				}
			}
		}
		return { items, undated };
	}

	private dateProperty(): BasesPropertyId {
		return this.config.getAsPropertyId('dateProperty') ?? DEFAULT_DATE_PROPERTY;
	}

	/**
	 * Makes the Base's own New button fill in the calendar's current day.
	 * Obsidian doesn't tell the view about that click, so it is caught on the way to the button.
	 * If the button already has its popover open, or the date property can't be written, such as the created date,
	 * Obsidian handles the click as usual.
	 */
	private onToolbarClick(evt: MouseEvent): void {
		const button = (evt.target as Element | null)?.closest('.bases-toolbar-new-item-menu');
		const dateProperty = this.dateProperty();
		if (!button || button.querySelector('.has-active-menu') || !dateProperty.startsWith('note.')) return;
		evt.stopPropagation();
		const name = dateProperty.slice('note.'.length);
		void this.createFileForView(undefined, (frontmatter: Record<string, unknown>) => {
			frontmatter[name] = dayKey(this.calendar.currentDate);
		});
	}
}

/**
 * The days in a date property, which can hold one date or a list, each with any times entered for it.
 * Anything that isn't a date is skipped.
 */
function entryDays(value: Value | null): Map<string, string[]> {
	const days = new Map<string, string[]>();
	for (const each of listValues(value)) {
		const date = parseDateText(String(each));
		if (!date) continue;
		const times = days.get(date.day) ?? [];
		days.set(date.day, times);
		if (date.time) times.push(date.time);
	}
	return days;
}

/** The text shown for a property under a note's title. It is empty if the property is. */
function valueText(value: Value | null): string {
	return listValues(value).map((each) => {
		const text = String(each);
		return each instanceof DateValue ? parseDateText(text)?.label ?? text : text;
	}).join(', ');
}

/** The items of a list, or a single value on its own. Empty values are left out. */
function listValues(value: Value | null): Value[] {
	const values = value instanceof ListValue
		? Array.from({ length: value.length() }, (_item, index) => value.get(index))
		: [value];
	return values.filter((each): each is Value => each !== null && !(each instanceof NullValue));
}
