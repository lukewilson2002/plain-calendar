import { PluginSettingTab } from 'obsidian';
import type { App, SettingDefinitionItem } from 'obsidian';
import { VIEW_MODES } from './dates';
import type { ViewMode } from './dates';
import { moment } from './moment';
import type { ShowChoices } from './noteSources';
import type PlainCalendarPlugin from './main';

export interface PlainCalendarSettings {
	/** `locale`, or a weekday name from `WEEKDAYS`. */
	firstDayOfWeek: string;
	view: ViewMode;
	show: ShowChoices;
}

export const DEFAULT_SETTINGS: PlainCalendarSettings = {
	firstDayOfWeek: 'locale',
	view: 'month',
	show: { daily: true, all: false, allBy: 'created', mentions: false },
};

/** Keys are names rather than numbers, because objects list number keys first and the dropdown follows key order. */
const WEEKDAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];

/** Fills in anything missing or invalid in saved data with the defaults. */
export function normalizeSettings(data: unknown): PlainCalendarSettings {
	const { firstDayOfWeek, view, show } = (data ?? {}) as Partial<PlainCalendarSettings>;
	return {
		firstDayOfWeek: firstDayOfWeek && WEEKDAYS.includes(firstDayOfWeek) ? firstDayOfWeek : DEFAULT_SETTINGS.firstDayOfWeek,
		view: view && VIEW_MODES.includes(view) ? view : DEFAULT_SETTINGS.view,
		show: normalizeShow(show),
	};
}

function normalizeShow(saved: Partial<ShowChoices> | undefined): ShowChoices {
	const defaults = DEFAULT_SETTINGS.show;
	const ticked = (key: 'daily' | 'all' | 'mentions') => {
		const value = saved?.[key];
		return typeof value === 'boolean' ? value : defaults[key];
	};
	return {
		daily: ticked('daily'),
		all: ticked('all'),
		allBy: saved?.allBy === 'modified' ? 'modified' : defaults.allBy,
		mentions: ticked('mentions'),
	};
}

/** 0 for Sunday through 6 for Saturday. `locale` follows the app's language. */
export function firstDayOfWeek(setting: string): number {
	const index = WEEKDAYS.indexOf(setting);
	return index >= 0 ? index : moment.localeData().firstDayOfWeek();
}

export class PlainCalendarSettingTab extends PluginSettingTab {
	private plugin: PlainCalendarPlugin;

	constructor(app: App, plugin: PlainCalendarPlugin) {
		super(app, plugin);
		this.plugin = plugin;
	}

	getSettingDefinitions(): SettingDefinitionItem[] {
		const weekdays = WEEKDAYS.map((key, index): [string, string] => [key, moment().day(index).format('dddd')]);
		return [{
			name: 'First day of the week',
			control: {
				type: 'dropdown',
				key: 'firstDayOfWeek',
				defaultValue: DEFAULT_SETTINGS.firstDayOfWeek,
				options: { locale: 'From language', ...Object.fromEntries(weekdays) },
			},
		}];
	}

	getControlValue(key: string): unknown {
		return key === 'firstDayOfWeek' ? this.plugin.settings.firstDayOfWeek : undefined;
	}

	async setControlValue(key: string, value: unknown): Promise<void> {
		if (key !== 'firstDayOfWeek' || typeof value !== 'string') return;
		this.plugin.settings.firstDayOfWeek = value;
		await this.plugin.saveSettings();
		this.plugin.refreshCalendars();
	}
}
