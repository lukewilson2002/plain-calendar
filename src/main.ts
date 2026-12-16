import { Plugin } from 'obsidian';
import type { WorkspaceLeaf } from 'obsidian';
import { CalendarTab, VIEW_TYPE_CALENDAR, isSideLeaf } from './CalendarTab';
import { registerCalendarBasesView } from './CalendarBasesView';
import type { Calendar } from './calendar/Calendar';
import { PlainCalendarSettingTab, normalizeSettings } from './settings';
import type { PlainCalendarSettings } from './settings';

export default class PlainCalendarPlugin extends Plugin {
	settings!: PlainCalendarSettings;
	/** The calendars in open Bases. */
	readonly basesCalendars = new Set<Calendar>();

	async onload(): Promise<void> {
		this.settings = normalizeSettings(await this.loadData());
		this.registerView(VIEW_TYPE_CALENDAR, (leaf) => new CalendarTab(leaf, this));
		this.registerHoverLinkSource(VIEW_TYPE_CALENDAR, { display: 'Plain Calendar', defaultMod: true });
		this.addRibbonIcon('calendar-days', 'Open calendar', () => void this.openCalendar());
		this.addCommand({ id: 'open-calendar', name: 'Open calendar', callback: () => void this.openCalendar() });
		this.addCommand({
			id: 'show-calendar-in-right-sidebar',
			name: 'Show calendar in right sidebar',
			callback: () => void this.showInSidebar(true),
		});
		this.app.workspace.onLayoutReady(() => void this.addSidebarOnce());
		this.addSettingTab(new PlainCalendarSettingTab(this.app, this));
		registerCalendarBasesView(this);
	}

	/** Obsidian calls this when a sync changes the saved settings, so a later save here doesn't undo them. */
	async onExternalSettingsChange(): Promise<void> {
		this.settings = normalizeSettings(await this.loadData());
		this.refreshCalendars();
	}

	async saveSettings(): Promise<void> {
		await this.saveData(this.settings);
	}

	/** Redraws open calendars, such as after the first day of the week changes. */
	refreshCalendars(): void {
		for (const leaf of this.app.workspace.getLeavesOfType(VIEW_TYPE_CALENDAR)) {
			if (leaf.view instanceof CalendarTab) leaf.view.refresh();
		}
		for (const calendar of this.basesCalendars) calendar.redraw();
	}

	/** Reveals a calendar in the main area, or opens one there. Sidebar calendars are left alone. */
	private async openCalendar(): Promise<void> {
		const { workspace } = this.app;
		const leaf = this.calendarLeaves().find((each) => !isSideLeaf(this.app, each)) ?? workspace.getLeaf('tab');
		if (leaf.view.getViewType() !== VIEW_TYPE_CALENDAR) {
			await leaf.setViewState({ type: VIEW_TYPE_CALENDAR, active: true });
		}
		await workspace.revealLeaf(leaf);
	}

	/** If `reveal` is false, a collapsed sidebar stays collapsed and focus stays where it is. */
	private async showInSidebar(reveal: boolean): Promise<void> {
		const { workspace } = this.app;
		const existing = this.calendarLeaves().find((leaf) => leaf.getRoot() === workspace.rightSplit);
		if (existing && !reveal) return;
		// `ensureSideLeaf` would return a calendar open in the main area, so only the right sidebar is searched.
		const leaf = existing ?? workspace.getRightLeaf(false);
		if (!leaf) return;
		if (!existing) await leaf.setViewState({ type: VIEW_TYPE_CALENDAR, active: reveal });
		if (reveal) await workspace.revealLeaf(leaf);
	}

	/**
	 * Adds a calendar to the right sidebar the first time the plugin runs on this device.
	 * This is remembered in local storage rather than settings, because settings sync between devices.
	 * If the user closes it, it isn't added again.
	 */
	private async addSidebarOnce(): Promise<void> {
		const key = 'plain-calendar-sidebar-added';
		if (this.app.loadLocalStorage(key)) return;
		await this.showInSidebar(false);
		this.app.saveLocalStorage(key, true);
	}

	private calendarLeaves(): WorkspaceLeaf[] {
		return this.app.workspace.getLeavesOfType(VIEW_TYPE_CALENDAR);
	}
}
