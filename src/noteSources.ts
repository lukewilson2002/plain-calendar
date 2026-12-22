import { getAllTags } from 'obsidian';
import type { App, CachedMetadata, TFile } from 'obsidian';
import type { Mention } from './calendar/excerpt';
import { dayKey, dayKeyOfTime } from './dates';
import { dailyNoteDay, linkedDay } from './dailyNotes';
import type { DailyNoteSettings } from './dailyNotes';
import { moment } from './moment';

/** One note on one day of the calendar. */
export interface CalendarItem {
	file: TFile;
	title: string;
	/** A timestamp in milliseconds. If set, the note is listed in time order after the daily note. */
	time?: number;
	/** Extra lines shown under the title in lists. */
	properties?: string[];
	/** Extra lines shown under the title in Month's wide grid. */
	cellProperties?: string[];
	/** A heading shown above the first note of each group in lists. */
	group?: string;
	/** If true, the note is listed first; Day view shows its body. */
	isDailyNote?: boolean;
}

/** Notes for each day, keyed by day key, in display order. */
export type DayItems = Map<string, CalendarItem[]>;

/** The Show menu's choices. */
export interface ShowChoices {
	daily: boolean;
	all: boolean;
	allBy: 'created' | 'modified';
	mentions: boolean;
}

/** What the calendar needs to know about a note, read from the vault and metadata cache. */
export interface NoteRecord {
	file: TFile;
	ctime: number;
	mtime: number;
	tags: string[];
	/** Paths of the notes this one links to. */
	links: string[];
	/** Link text of links to notes that don't exist. */
	unresolvedLinks: string[];
}

export function readNoteRecords(app: App): NoteRecord[] {
	const { metadataCache } = app;
	return app.vault.getMarkdownFiles().map((file) => {
		const cache = metadataCache.getFileCache(file);
		return {
			file,
			ctime: file.stat.ctime,
			mtime: file.stat.mtime,
			tags: (cache && getAllTags(cache)) ?? [],
			links: Object.keys(metadataCache.resolvedLinks[file.path] ?? {}),
			unresolvedLinks: Object.keys(metadataCache.unresolvedLinks[file.path] ?? {}),
		};
	});
}

/** Returns the day key for a tag ending in `YYYY/MM/DD`, such as `#journal/2026/12/16`, if that date exists. */
export function datedTagDay(tag: string): string | null {
	const match = /(?:^|\/)(\d{4}\/\d{2}\/\d{2})$/.exec(tag.replace(/^#/, ''));
	if (!match?.[1]) return null;
	const day = moment(match[1], 'YYYY/MM/DD', true);
	return day.isValid() ? dayKey(day) : null;
}

/**
 * Works out the day for note paths, links and tags, and remembers each answer.
 * Strict date parsing is slow, and every rebuild asks about the same text again.
 * Make a new one when the daily note settings change.
 */
export class DayParser {
	readonly settings: DailyNoteSettings;
	private paths = new Map<string, string | null>();
	private links = new Map<string, string | null>();
	private tags = new Map<string, string | null>();

	constructor(settings: DailyNoteSettings) {
		this.settings = settings;
	}

	/** The day of a daily note, or null if the path isn't one. */
	dailyNote(path: string): string | null {
		return remember(this.paths, path, () => dailyNoteDay(this.settings, path));
	}

	link(linkpath: string): string | null {
		return remember(this.links, linkpath, () => linkedDay(this.settings, linkpath));
	}

	tag(tag: string): string | null {
		return remember(this.tags, tag, () => datedTagDay(tag));
	}
}

function remember(cache: Map<string, string | null>, key: string, compute: () => string | null): string | null {
	let value = cache.get(key);
	if (value === undefined) {
		value = compute();
		cache.set(key, value);
	}
	return value;
}

/** Days a note links to or tags. A daily note doesn't count as mentioning its own day. */
function mentionedDays(note: NoteRecord, parser: DayParser, ownDay: string | null): Set<string> {
	const days = new Set<string>();
	const add = (day: string | null) => {
		if (day && day !== ownDay) days.add(day);
	};
	for (const tag of note.tags) add(parser.tag(tag));
	for (const path of note.links) add(parser.dailyNote(path));
	for (const link of note.unresolvedLinks) add(parser.link(link));
	return days;
}

/**
 * Finds the first link or tag in a note's text that names the day.
 * Returns null if only the note's properties name it, since they aren't part of the text.
 * `resolve` returns the path of the note a link points to, or null if it doesn't exist.
 */
export function findMention(
	cache: Pick<CachedMetadata, 'links' | 'embeds' | 'tags'>, day: string, parser: DayParser,
	resolve: (link: string) => string | null,
): Mention | null {
	const mentions: Mention[] = [];
	for (const { link, displayText, position } of [...cache.links ?? [], ...cache.embeds ?? []]) {
		const linkpath = link.replace(/#.*$/, '');
		const path = resolve(linkpath);
		if ((path ? parser.dailyNote(path) : parser.link(linkpath)) !== day) continue;
		mentions.push({ start: position.start.offset, end: position.end.offset, text: displayText || link });
	}
	for (const { tag, position } of cache.tags ?? []) {
		if (parser.tag(tag) === day) mentions.push({ start: position.start.offset, end: position.end.offset, text: tag });
	}
	return mentions.sort((a, b) => a.start - b.start)[0] ?? null;
}

const collator = new Intl.Collator();

function compareItems(a: CalendarItem, b: CalendarItem): number {
	if (a.isDailyNote !== b.isDailyNote) return a.isDailyNote ? -1 : 1;
	if (a.time !== undefined && b.time !== undefined && a.time !== b.time) return a.time - b.time;
	if ((a.time === undefined) !== (b.time === undefined)) return a.time === undefined ? 1 : -1;
	return collator.compare(a.title, b.title);
}

/**
 * Merges the ticked sources into one list per day.
 * A note appears at most once per day.
 * If Daily notes is ticked, a daily note appears only on its own day.
 * A daily note never has a time, since its file times don't say anything about its day.
 */
export function buildDayItems(notes: NoteRecord[], parser: DayParser, choices: ShowChoices): DayItems {
	const byDay = new Map<string, Map<string, CalendarItem>>();
	// The first placement of a note on a day wins, so a timed All notes entry beats a mention.
	const place = (day: string, item: CalendarItem) => {
		const items = byDay.get(day) ?? new Map<string, CalendarItem>();
		byDay.set(day, items);
		if (!items.has(item.file.path)) items.set(item.file.path, item);
	};
	for (const note of notes) {
		const { file } = note;
		const title = file.basename;
		const ownDay = parser.dailyNote(file.path);
		if (choices.daily && ownDay) {
			place(ownDay, { file, title, isDailyNote: true });
			continue;
		}
		if (choices.all) {
			const time = choices.allBy === 'created' ? note.ctime : note.mtime;
			place(dayKeyOfTime(time), ownDay ? { file, title } : { file, title, time });
		}
		if (choices.mentions) {
			for (const day of mentionedDays(note, parser, ownDay)) place(day, { file, title });
		}
	}
	return new Map([...byDay].map(([day, items]) => [day, [...items.values()].sort(compareItems)]));
}
