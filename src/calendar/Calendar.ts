import { Component, Keymap, moment, setIcon } from 'obsidian';
import type { App, HoverParent, HoverPopover, TFile } from 'obsidian';
import type { Moment } from 'moment';
import { VIEW_MODES, dayKey, periodTitle, stepDate } from '../dates';
import type { ViewMode } from '../dates';
import type { CalendarItem, DayItems } from '../noteSources';
import type { Mention } from './excerpt';
import { renderYear } from './year';
import { renderMonth } from './month';
import { renderWeek } from './week';
import { renderDay } from './day';

/** A button that Day view shows for a day, such as "Create daily note". */
export interface DayAction {
	label: string;
	run(): Promise<void>;
}

/** What a host (the calendar tab or a Bases view) provides to the calendar. */
export interface CalendarHost {
	app: App;
	/** The source ID registered with `registerHoverLinkSource`, for page previews. */
	hoverSource: string;
	/** The view to start in. */
	view: ViewMode;
	/** 0 for Sunday through 6 for Saturday. */
	firstDayOfWeek(): number;
	/** Called when the user switches view, so the host can save it. */
	onViewChange?(view: ViewMode): void;
	/** Adds host-specific controls to the toolbar, such as the Show menu. */
	renderToolbarExtras?(el: HTMLElement): void;
	/** Returns the action Day view offers for a day, or null for none. */
	dayAction?(day: Moment, items: CalendarItem[]): DayAction | null;
	/** Finds where a note's text mentions the day, so Day view can highlight it. */
	findMention?(file: TFile, day: Moment): Mention | null;
}

/** What each view's render function uses to draw itself. */
export interface RenderContext {
	app: App;
	/** The day the view is centred on. In narrow Month view, it is the selected day. */
	date: Moment;
	firstDay: number;
	today: string;
	items(day: Moment): CalendarItem[];
	/** Switches view and date, such as from a day number to Day view. */
	show(view: ViewMode, date: Moment): void;
	/** Moves the date within the current view, such as selecting a day in narrow Month view. */
	select(date: Moment): void;
	/** Adds a button that opens the note, with a page preview on hover. */
	noteButton(parent: HTMLElement, item: CalendarItem, focusKey: string): HTMLButtonElement;
	/** Owns child components for this draw, such as rendered Markdown. They unload on the next draw. */
	component: Component;
	/** True until the next draw, so slow async work can tell if it is out of date. */
	isCurrent: () => boolean;
	/** Restores scroll position after async content changes the height. */
	restoreScroll: () => void;
	dayAction(day: Moment, items: CalendarItem[]): DayAction | null;
	findMention(file: TFile, day: Moment): Mention | null;
	/** Paths of daily notes the reader expanded. It is kept across redraws, so they stay expanded. */
	expanded: Set<string>;
	/** Opens a link from rendered Markdown, relative to the note it came from. */
	openLink(linktext: string, sourcePath: string, evt: MouseEvent): void;
	hoverLink(evt: MouseEvent, targetEl: HTMLElement, linktext: string, sourcePath: string): void;
}

const RENDERERS: Record<ViewMode, (el: HTMLElement, ctx: RenderContext) => void> = {
	year: renderYear,
	month: renderMonth,
	week: renderWeek,
	day: renderDay,
};

export const VIEW_LABELS: Record<ViewMode, string> = { year: 'Year', month: 'Month', week: 'Week', day: 'Day' };

/**
 * The calendar's toolbar and views, shared by every host.
 * The host passes notes in with `setItems`, and adds this as a child component.
 */
export class Calendar extends Component implements HoverParent {
	hoverPopover: HoverPopover | null = null;

	private host: CalendarHost;
	private view: ViewMode;
	private date = moment().startOf('day');
	private items: DayItems = new Map();
	private generation = 0;
	private expanded = new Set<string>();
	private drawComponent: Component | null = null;
	private today = dayKey(moment());

	private rootEl: HTMLElement;
	private titleEl: HTMLElement;
	private shownTitle = '';
	private viewButtons = new Map<ViewMode, HTMLButtonElement>();
	private noticeEl: HTMLElement;
	private bodyEl: HTMLElement;

	constructor(parentEl: HTMLElement, host: CalendarHost) {
		super();
		this.host = host;
		this.view = host.view;
		// The outer element is the size container, so the inner one can be styled by the calendar's own width.
		this.rootEl = parentEl.createDiv('plain-calendar');
		const inner = this.rootEl.createDiv('pc-inner');
		this.titleEl = this.buildToolbar(inner);
		this.noticeEl = inner.createDiv({ cls: 'pc-notice', attr: { role: 'status' } });
		this.bodyEl = inner.createDiv('pc-body');
	}

	onload(): void {
		this.registerInterval(window.setInterval(() => {
			if (dayKey(moment()) !== this.today) this.draw();
		}, 60_000));
		this.draw(true);
	}

	onunload(): void {
		this.rootEl.remove();
	}

	/** Replaces the notes shown. If `notice` is set, it is shown above the calendar, such as "Choose notes to show". */
	setItems(items: DayItems, notice = ''): void {
		this.items = items;
		this.noticeEl.setText(notice);
		this.draw();
	}

	/** Draws the same notes again, such as after the first day of the week changes. */
	redraw(): void {
		this.draw();
	}

	/** The day that Day view shows. In the other views, it is the day the view is centred on. */
	get currentDate(): Moment {
		return this.date;
	}

	private buildToolbar(parent: HTMLElement): HTMLElement {
		const toolbar = parent.createDiv('pc-toolbar');
		const top = toolbar.createDiv('pc-toolbar-row');
		const title = top.createDiv('pc-title');
		const nav = top.createDiv('pc-nav');
		this.iconButton(nav, 'chevron-left', 'Previous', () => this.show(this.view, stepDate(this.date, this.view, -1)));
		nav.createEl('button', { cls: 'pc-plain pc-today', text: 'Today' })
			.addEventListener('click', () => this.show(this.view, moment().startOf('day'), true));
		this.iconButton(nav, 'chevron-right', 'Next', () => this.show(this.view, stepDate(this.date, this.view, 1)));

		const bottom = toolbar.createDiv('pc-toolbar-row');
		const views = bottom.createDiv({ cls: 'pc-views', attr: { role: 'group', 'aria-label': 'View' } });
		for (const view of VIEW_MODES) {
			const button = views.createEl('button', { cls: 'pc-plain pc-view-button', text: VIEW_LABELS[view] });
			button.addEventListener('click', () => this.show(view, this.date));
			this.viewButtons.set(view, button);
		}
		this.host.renderToolbarExtras?.(bottom.createDiv('pc-toolbar-extras'));
		return title;
	}

	private iconButton(parent: HTMLElement, icon: string, label: string, onClick: () => void): void {
		const button = parent.createEl('button', { cls: 'clickable-icon pc-icon-button', attr: { 'aria-label': label } });
		setIcon(button, icon);
		button.addEventListener('click', onClick);
	}

	/** Switches view without telling the host, such as when it restores a saved view. */
	setView(view: ViewMode): void {
		if (view === this.view) return;
		this.view = view;
		this.draw(true);
	}

	/** If `reveal` is true, or the view changes, the current date's part of the view is scrolled into sight. */
	private show(view: ViewMode, date: Moment, reveal = false): void {
		const changed = view !== this.view;
		if (changed) this.host.onViewChange?.(view);
		this.view = view;
		this.date = date.clone().startOf('day');
		this.draw(reveal || changed);
	}

	/**
	 * Redraws the toolbar title and the current view.
	 * If `reveal` is true, an element the view marks with `data-anchor` is scrolled into sight.
	 * If the view and period are unchanged, such as after a vault change, scroll position is kept.
	 * Keyboard focus returns to the same day or note if it is still shown.
	 */
	private draw(reveal = false): void {
		const generation = ++this.generation;
		const firstDay = this.host.firstDayOfWeek();
		const title = periodTitle(this.date, this.view, firstDay);
		const samePlace = title === this.shownTitle && this.bodyEl.dataset.view === this.view;
		this.shownTitle = title;
		const scrollTop = samePlace ? this.bodyEl.scrollTop : 0;
		const focusKey = this.focusedKey();
		if (this.drawComponent) this.removeChild(this.drawComponent);
		const component = this.addChild(new Component());
		this.drawComponent = component;
		this.today = dayKey(moment());

		this.updateToolbar(title, firstDay);

		const restoreScroll = this.scrollRestorer(scrollTop);
		const ctx = this.context(component, firstDay, () => generation === this.generation, restoreScroll);
		this.bodyEl.empty();
		this.bodyEl.dataset.view = this.view;
		RENDERERS[this.view](this.bodyEl.createDiv(`pc-${this.view}`), ctx);
		restoreScroll();
		if (reveal) this.bodyEl.querySelector('[data-anchor]')?.scrollIntoView({ block: 'nearest' });
		if (focusKey) this.focusByKey(focusKey);
	}

	/**
	 * Returns a function that scrolls down to the saved position, as far as the content so far allows.
	 * Call it again each time async content makes the view taller.
	 * Once the position is reached, or the reader scrolls up, it does nothing more.
	 */
	private scrollRestorer(target: number): () => void {
		const { bodyEl } = this;
		let reached = 0;
		let done = false;
		return () => {
			done ||= bodyEl.scrollTop < reached;
			if (done) return;
			if (bodyEl.scrollTop < target) bodyEl.scrollTop = target;
			reached = bodyEl.scrollTop;
			// Screens can round the position down by part of a pixel.
			done = reached >= target - 1;
		};
	}

	/** CSS shows the short title when the calendar is narrow. */
	private updateToolbar(title: string, firstDay: number): void {
		this.titleEl.empty();
		this.titleEl.createSpan({ cls: 'pc-title-long', text: title });
		this.titleEl.createSpan({ cls: 'pc-title-short', text: periodTitle(this.date, this.view, firstDay, true) });
		for (const [view, button] of this.viewButtons) {
			button.setAttribute('aria-pressed', String(view === this.view));
		}
	}

	private context(
		component: Component, firstDay: number, isCurrent: () => boolean, restoreScroll: () => void,
	): RenderContext {
		const { app } = this.host;
		return {
			app,
			date: this.date,
			firstDay,
			today: this.today,
			component,
			isCurrent,
			restoreScroll,
			items: (day) => this.items.get(dayKey(day)) ?? [],
			show: (view, date) => this.show(view, date),
			select: (date) => this.show(this.view, date),
			noteButton: (parent, item, focusKey) => this.noteButton(parent, item, focusKey),
			dayAction: (day, items) => this.host.dayAction?.(day, items) ?? null,
			findMention: (file, day) => this.host.findMention?.(file, day) ?? null,
			expanded: this.expanded,
			openLink: (linktext, sourcePath, evt) => {
				void app.workspace.openLinkText(linktext, sourcePath, Keymap.isModEvent(evt));
			},
			hoverLink: (evt, targetEl, linktext, sourcePath) => this.hoverLink(evt, targetEl, linktext, sourcePath),
		};
	}

	private noteButton(parent: HTMLElement, item: CalendarItem, focusKey: string): HTMLButtonElement {
		const button = parent.createEl('button', { cls: 'pc-plain pc-note', text: item.title });
		button.dataset.focusKey = focusKey;
		button.onClickEvent((evt) => {
			if (evt.button > 1) return;
			void this.host.app.workspace.getLeaf(Keymap.isModEvent(evt)).openFile(item.file);
		});
		button.addEventListener('mouseover', (evt) => this.hoverLink(evt, button, item.file.path, ''));
		return button;
	}

	private hoverLink(event: MouseEvent, targetEl: HTMLElement, linktext: string, sourcePath: string): void {
		this.host.app.workspace.trigger('hover-link', {
			event, source: this.host.hoverSource, hoverParent: this, targetEl, linktext, sourcePath,
		});
	}

	private focusedKey(): string | undefined {
		const active = this.bodyEl.ownerDocument.activeElement;
		if (!active || !this.bodyEl.contains(active)) return undefined;
		return active.closest<HTMLElement>('[data-focus-key]')?.dataset.focusKey;
	}

	private focusByKey(key: string): void {
		const match = Array.from(this.bodyEl.querySelectorAll<HTMLElement>('[data-focus-key]'))
			// Month draws both layouts, so the same key can also be on a hidden element.
			.find((el) => el.dataset.focusKey === key && el.isShown());
		match?.focus({ preventScroll: true });
	}
}
