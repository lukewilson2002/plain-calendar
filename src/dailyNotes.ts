import { normalizePath } from 'obsidian';
import type { App, TFile } from 'obsidian';
import type { Moment } from 'moment';
import { dayKey } from './dates';
import { moment } from './moment';

/** The core Daily notes plugin's settings. */
export interface DailyNoteSettings {
	folder: string;
	format: string;
	template: string;
}

const DEFAULT_FORMAT = 'YYYY-MM-DD';

/** The core Templates plugin's formats for a plain `{{date}}` and `{{time}}`. */
export interface TemplateFormats {
	date: string;
	time: string;
}

/** Returns the JSON object's string values, trimmed. Missing or invalid JSON gives an empty object. */
function readSettingsJson(json: string | null): Record<string, string> {
	let parsed: unknown = null;
	try {
		parsed = json ? JSON.parse(json) : null;
	} catch {
		// Invalid JSON is treated as missing.
	}
	if (!parsed || typeof parsed !== 'object') return {};
	return Object.fromEntries(Object.entries(parsed).flatMap(([key, value]): [string, string][] =>
		typeof value === 'string' ? [[key, value.trim()]] : []));
}

/** If the JSON is missing or invalid, the core plugin's defaults apply: the vault root and `YYYY-MM-DD`. */
export function parseDailyNoteSettings(json: string | null): DailyNoteSettings {
	const raw = readSettingsJson(json);
	const folder = normalizePath(raw.folder ?? '');
	return {
		folder: folder === '/' ? '' : folder,
		format: raw.format || DEFAULT_FORMAT,
		template: raw.template ?? '',
	};
}

export function parseTemplateFormats(json: string | null): TemplateFormats {
	const raw = readSettingsJson(json);
	return { date: raw.dateFormat || 'YYYY-MM-DD', time: raw.timeFormat || 'HH:mm' };
}

/** There is no public API for core plugin settings, so they are read from the plugins' own files. */
async function readConfigFile(app: App, name: string): Promise<string | null> {
	const path = normalizePath(`${app.vault.configDir}/${name}`);
	return (await app.vault.adapter.exists(path)) ? app.vault.adapter.read(path) : null;
}

export async function loadDailyNoteSettings(app: App): Promise<DailyNoteSettings> {
	return parseDailyNoteSettings(await readConfigFile(app, 'daily-notes.json'));
}

export function dailyNotePath(settings: DailyNoteSettings, day: Moment): string {
	const name = `${day.format(settings.format)}.md`;
	return normalizePath(settings.folder ? `${settings.folder}/${name}` : name);
}

/**
 * Returns the day key if the path is a daily note, otherwise null.
 * The whole path below the folder must match the format, which may contain slashes.
 */
export function dailyNoteDay(settings: DailyNoteSettings, path: string): string | null {
	const prefix = settings.folder ? `${settings.folder}/` : '';
	if (!path.startsWith(prefix) || !path.endsWith('.md')) return null;
	return strictDay(path.slice(prefix.length, -'.md'.length), settings.format);
}

/**
 * Returns the day a link points to, whether or not that daily note exists yet.
 * A link may give the full path or, like most links, only the note's name, with or without `.md`.
 */
export function linkedDay(settings: DailyNoteSettings, linkpath: string): string | null {
	const name = linkpath.replace(/\.md$/, '');
	const fromPath = dailyNoteDay(settings, `${normalizePath(name)}.md`);
	if (fromPath || name.includes('/')) return fromPath;
	const nameFormat = settings.format.slice(settings.format.lastIndexOf('/') + 1);
	// If the name alone doesn't hold a year, month and day, such as `DD`, it can't identify a day.
	if (!/Y/.test(nameFormat) || !/M/.test(nameFormat) || !/D/.test(nameFormat)) return null;
	return strictDay(name, nameFormat);
}

/** Moment's strict mode still accepts some mismatches, so the text must also format back to itself. */
function strictDay(text: string, format: string): string | null {
	const day = moment(text, format, true);
	return day.isValid() && day.format(format) === text ? dayKey(day) : null;
}

/**
 * Fills in `{{title}}`, `{{date}}`, `{{time}}`, `{{date:FORMAT}}` and `{{time:FORMAT}}`.
 * Dates are the note's day, at the current time of day.
 */
export function fillTemplate(
	template: string, day: Moment, title: string, formats: TemplateFormats, now: Moment = moment(),
): string {
	const at = day.clone().set({ hour: now.hour(), minute: now.minute(), second: now.second() });
	return template.replace(/\{\{\s*(date|time|title)\s*(?::([^}]*))?\}\}/gi, (_match, name: string, format?: string) => {
		const key = name.toLowerCase();
		if (key === 'title') return title;
		return at.format(format?.trim() || (key === 'date' ? formats.date : formats.time));
	});
}

/** Every folder above the path, outermost first. */
export function parentFolders(path: string): string[] {
	const parts = path.split('/').slice(0, -1);
	return parts.map((_part, index) => parts.slice(0, index + 1).join('/'));
}

export async function createDailyNote(app: App, settings: DailyNoteSettings, day: Moment): Promise<TFile> {
	const { vault } = app;
	const path = dailyNotePath(settings, day);
	const existing = vault.getFileByPath(path);
	if (existing) return existing;
	for (const folder of parentFolders(path)) {
		if (!vault.getFolderByPath(folder)) await vault.createFolder(folder);
	}
	const template = findTemplate(app, settings.template);
	const title = path.slice(path.lastIndexOf('/') + 1, -'.md'.length);
	const formats = parseTemplateFormats(await readConfigFile(app, 'templates.json'));
	const content = template ? fillTemplate(await vault.cachedRead(template), day, title, formats) : '';
	return vault.create(path, content);
}

/** The setting usually leaves out `.md`, and may be a bare note name. */
function findTemplate(app: App, template: string): TFile | null {
	if (!template) return null;
	const path = normalizePath(template.endsWith('.md') ? template : `${template}.md`);
	return app.vault.getFileByPath(path) ?? app.metadataCache.getFirstLinkpathDest(template, '');
}

/** Removes a leading `---` frontmatter block. */
export function stripFrontmatter(markdown: string): string {
	const match = /^---\r?\n(?:[\s\S]*?\r?\n)??---[ \t]*(?:\r?\n|$)/.exec(markdown);
	return match ? markdown.slice(match[0].length) : markdown;
}
