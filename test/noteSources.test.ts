import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { TFile } from 'obsidian';
import { parseDailyNoteSettings } from '../src/dailyNotes';
import { DayParser, buildDayItems, datedTagDay, findMention } from '../src/noteSources';
import type { NoteRecord, ShowChoices } from '../src/noteSources';

const parser = new DayParser(parseDailyNoteSettings(null));
const at = (day: number, hour = 12) => new Date(2026, 11, day, hour).getTime();

function note(path: string, fields: Partial<Omit<NoteRecord, 'file'>> = {}): NoteRecord {
	const basename = path.slice(path.lastIndexOf('/') + 1, -'.md'.length);
	return { file: { path, basename } as TFile, ctime: at(1), mtime: at(1), tags: [], links: [], unresolvedLinks: [], ...fields };
}

const notes = [
	note('2026-12-16.md', { ctime: at(10), mtime: at(17), links: ['2026-12-15.md'] }),
	note('2026-12-15.md', { ctime: at(15, 8), mtime: at(16, 9) }),
	note('Zebra idea.md', { ctime: at(16, 7), mtime: at(17), tags: ['#journal/2026/12/16'] }),
	note('Apple idea.md', { ctime: at(14), mtime: at(14), unresolvedLinks: ['2026-12-20.md'] }),
	note('Morning plan.md', { ctime: at(16, 6), mtime: at(16, 6) }),
	note('Late plan.md', { ctime: at(16, 22), mtime: at(16, 22), links: ['2026-12-16.md'] }),
];

const choose = (choices: Partial<ShowChoices>): ShowChoices =>
	({ daily: false, all: false, allBy: 'created', mentions: false, ...choices });
const titles = (choices: Partial<ShowChoices>, day: string) =>
	buildDayItems(notes, parser, choose(choices)).get(day)?.map((item) => item.title) ?? [];

test('nothing ticked shows nothing', () => {
	assert.equal(buildDayItems(notes, parser, choose({})).size, 0);
});

test('daily notes appear on their own day', () => {
	const items = buildDayItems(notes, parser, choose({ daily: true }));
	assert.deepEqual([...items.keys()].sort(), ['2026-12-15', '2026-12-16']);
	assert.equal(items.get('2026-12-16')?.[0]?.isDailyNote, true);
});

test('all notes by created or modified date, never both', () => {
	assert.deepEqual(titles({ all: true }, '2026-12-16'), ['Morning plan', 'Zebra idea', 'Late plan']);
	assert.deepEqual(titles({ all: true, allBy: 'modified' }, '2026-12-16'), ['Morning plan', 'Late plan', '2026-12-15']);
	assert.deepEqual(titles({ all: true, allBy: 'modified' }, '2026-12-17'), ['Zebra idea', '2026-12-16']);
});

test('a daily note never has a time', () => {
	for (const daily of [true, false]) {
		const items = [...buildDayItems(notes, parser, choose({ daily, all: true })).values()].flat();
		const dailyNote = items.find((item) => item.file.path === '2026-12-16.md');
		assert.ok(dailyNote);
		assert.equal(dailyNote.time, undefined);
	}
});

test('while daily notes is ticked, a daily note stays on its own day', () => {
	assert.deepEqual(titles({ daily: true, all: true, allBy: 'modified' }, '2026-12-16'), ['2026-12-16', 'Morning plan', 'Late plan']);
	assert.deepEqual(titles({ daily: true, all: true, allBy: 'modified' }, '2026-12-17'), ['Zebra idea']);
});

test('date mentions by tag and link, including days with no daily note', () => {
	assert.deepEqual(titles({ mentions: true }, '2026-12-16'), ['Late plan', 'Zebra idea']);
	assert.deepEqual(titles({ mentions: true }, '2026-12-20'), ['Apple idea']);
	assert.deepEqual(titles({ mentions: true }, '2026-12-15'), ['2026-12-16']);
});

test('a daily note does not mention its own day', () => {
	const own = note('2026-12-18.md', { tags: ['#journal/2026/12/18'], unresolvedLinks: ['2026-12-18'] });
	assert.equal(buildDayItems([own], parser, choose({ mentions: true })).size, 0);
});

test('a note appears once per day, in order: daily note, timed notes, then by name', () => {
	const items = buildDayItems(notes, parser, choose({ daily: true, all: true, mentions: true })).get('2026-12-16') ?? [];
	assert.deepEqual(items.map((item) => item.title), ['2026-12-16', 'Morning plan', 'Zebra idea', 'Late plan']);
	assert.equal(new Set(items.map((item) => item.file.path)).size, items.length);
	const both = buildDayItems(notes, parser, choose({ all: true, mentions: true })).get('2026-12-14') ?? [];
	assert.deepEqual(both.map((item) => item.title), ['Apple idea']);
});

test('dated tags', () => {
	assert.equal(datedTagDay('#journal/2026/12/16'), '2026-12-16');
	assert.equal(datedTagDay('2026/12/16'), '2026-12-16');
	assert.equal(datedTagDay('#journal/2026/13/40'), null);
	assert.equal(datedTagDay('#journal/2026/02/30'), null);
	assert.equal(datedTagDay('#journal/12026/12/16'), null);
	assert.equal(datedTagDay('#journal/2026/12/16/extra'), null);
	assert.equal(datedTagDay('#journal/2026-12-16'), null);
});

test('findMention returns the first link or tag in the text that names the day', () => {
	const at = (start: number, end: number) => ({
		start: { line: 0, col: start, offset: start }, end: { line: 0, col: end, offset: end },
	});
	const link = (link: string, displayText: string, start: number) =>
		({ link, displayText, original: `[[${link}]]`, position: at(start, start + 10) });
	const cache = {
		links: [link('Other', 'Other', 0), link('2026-12-16#Evening', 'that evening', 50), link('Today', 'Today', 80)],
		tags: [{ tag: '#journal/2026/12/16', position: at(70, 89) }],
	};
	const resolve = (path: string) => path === 'Today' ? '2026-12-17.md' : null;
	assert.deepEqual(findMention(cache, '2026-12-16', parser, resolve), { start: 50, end: 60, text: 'that evening' });
	assert.deepEqual(findMention(cache, '2026-12-17', parser, resolve), { start: 80, end: 90, text: 'Today' });
	assert.equal(findMention(cache, '2026-12-18', parser, resolve), null);
});
