import { ItemView, Notice, debounce } from 'obsidian';
import type { App, TFile, ViewStateResult, WorkspaceLeaf } from 'obsidian';
import type { Moment } from 'moment';
import { Calendar } from './calendar/Calendar';
import type { DayAction } from './calendar/Calendar';
import type { Mention } from './calendar/excerpt';
import { VIEW_MODES, dayKey } from './dates';
import type { ViewMode } from './dates';
import { createDailyNote, loadDailyNoteSettings } from './dailyNotes';
import type { DailyNoteSettings } from './dailyNotes';
import { DayParser, buildDayItems, findMention, readNoteRecords } from './noteSources';
import type { CalendarItem } from './noteSources';
import { firstDayOfWeek } from './settings';
import { addShowMenu } from './showMenu';
import type PlainCalendarPlugin from './main';

export const VIEW_TYPE_CALENDAR = 'plain-calendar';

export function isSideLeaf(app: App, leaf: WorkspaceLeaf): boolean {
	const root = leaf.getRoot();
	return root === app.workspace.leftSplit || root === app.workspace.rightSplit;
}

/**
 * The calendar in a tab or a sidebar, showing notes picked in the Show menu.
 * Each one keeps its own view in its leaf state, so a sidebar and a main tab don't change each other.
 */
export class CalendarTab extends ItemView {
	/** Opening a note uses another tab instead of replacing the calendar. */
	navigation = false;
	private plugin: PlainCalendarPlugin;
	private calendar: Calendar | null = null;
	/** Null until the daily note settings have loaded. */
	private parser: DayParser | null = null;
	/** True if notes changed while the tab was hidden, so it redraws when shown. */
	private stale = false;
	/** Null until set by the saved leaf state or by opening. */
	private view: ViewMode | null = null;

	constructor(leaf: WorkspaceLeaf, plugin: PlainCalendarPlugin) {
		super(leaf);
		this.plugin = plugin;
	}

	getViewType(): string {
		return VIEW_TYPE_CALENDAR;
	}

	getDisplayText(): string {
		return 'Calendar';
	}

	getIcon(): string {
		return 'calendar-days';
	}

	async onOpen(): Promise<void> {
		const { app, plugin } = this;
		this.contentEl.addClass('plain-calendar-view');
		// A new sidebar calendar starts in Month. A new main tab starts in the view last used in a main tab.
		this.view ??= isSideLeaf(app, this.leaf) ? 'month' : plugin.settings.view;
		this.calendar = this.addChild(new Calendar(this.contentEl, {
			app,
			hoverSource: VIEW_TYPE_CALENDAR,
			view: this.view,
			firstDayOfWeek: () => firstDayOfWeek(plugin.settings.firstDayOfWeek),
			onViewChange: (view) => {
				this.view = view;
				app.workspace.requestSaveLayout();
				if (isSideLeaf(app, this.leaf)) return;
				plugin.settings.view = view;
				void plugin.saveSettings();
			},
			renderToolbarExtras: (el) => addShowMenu(el, this, () => plugin.settings.show, (show) => {
				plugin.settings.show = show;
				void plugin.saveSettings();
				plugin.refreshCalendars();
			}),
			dayAction: (day, items) => this.dayAction(day, items),
			findMention: (file, day) => this.findMention(file, day),
		}));
		this.registerRefreshes();
		await this.reloadDailyNotes();
	}

	private registerRefreshes(): void {
		const { app } = this;
		// One save fires several events, so they share one redraw once things go quiet.
		// An edit is caught by `changed`, which follows `modify` once the note is parsed.
		const refreshSoon = debounce(() => this.refresh(), 300, true);
		this.registerEvent(app.vault.on('create', refreshSoon));
		this.registerEvent(app.vault.on('delete', refreshSoon));
		this.registerEvent(app.vault.on('rename', refreshSoon));
		this.registerEvent(app.metadataCache.on('changed', refreshSoon));
		this.registerEvent(app.metadataCache.on('resolved', refreshSoon));
		// The daily note settings have no change event, so they are reread whenever the calendar gains focus.
		this.registerEvent(app.workspace.on('active-leaf-change', (leaf) => {
			if (leaf === this.leaf) void this.reloadDailyNotes();
		}));
		this.registerEvent(app.workspace.on('layout-change', () => {
			if (this.stale) this.refresh();
		}));
	}

	getState(): Record<string, unknown> {
		return { ...super.getState(), view: this.view };
	}

	async setState(state: unknown, result: ViewStateResult): Promise<void> {
		const view = (state as { view?: ViewMode } | null)?.view;
		if (view && VIEW_MODES.includes(view)) {
			this.view = view;
			this.calendar?.setView(view);
		}
		await super.setState(state, result);
	}

	async onClose(): Promise<void> {
		this.calendar = null;
	}

	onResize(): void {
		if (this.stale) this.refresh();
	}

	/** Rebuilds the notes for each day and redraws. If the tab is hidden, it waits until it is shown. */
	refresh(): void {
		if (!this.calendar || !this.parser) return;
		if (!this.contentEl.isShown()) {
			this.stale = true;
			return;
		}
		this.stale = false;
		const { show } = this.plugin.settings;
		if (!show.daily && !show.all && !show.mentions) {
			this.calendar.setItems(new Map(), 'Choose notes to show');
			return;
		}
		this.calendar.setItems(buildDayItems(readNoteRecords(this.app), this.parser, show));
	}

	/** Redraws only if the settings changed, since the parser's remembered days depend on them. */
	private async reloadDailyNotes(): Promise<DailyNoteSettings> {
		const settings = await loadDailyNoteSettings(this.app);
		if (!this.parser || JSON.stringify(settings) !== JSON.stringify(this.parser.settings)) {
			this.parser = new DayParser(settings);
			this.refresh();
		}
		return settings;
	}

	private findMention(file: TFile, day: Moment): Mention | null {
		const { metadataCache } = this.app;
		const cache = metadataCache.getFileCache(file);
		if (!cache || !this.parser || !this.plugin.settings.show.mentions) return null;
		return findMention(cache, dayKey(day), this.parser,
			(link) => metadataCache.getFirstLinkpathDest(link, file.path)?.path ?? null);
	}

	/** Offers to create the day's daily note while Daily notes is ticked and it doesn't exist. */
	private dayAction(day: Moment, items: CalendarItem[]): DayAction | null {
		if (!this.parser || !this.plugin.settings.show.daily || items.some((item) => item.isDailyNote)) return null;
		return {
			label: 'Create daily note',
			run: async () => {
				try {
					// The settings may have changed since the calendar last gained focus.
					const settings = await this.reloadDailyNotes();
					const file = await createDailyNote(this.app, settings, day);
					await this.app.workspace.getLeaf(false).openFile(file);
				} catch (error) {
					new Notice(`Couldn't create the daily note: ${error instanceof Error ? error.message : String(error)}`);
				}
			},
		};
	}
}
