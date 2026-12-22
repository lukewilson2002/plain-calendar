import { test } from 'node:test';
import assert from 'node:assert/strict';
import { moment } from '../src/moment';
import {
	dailyNoteDay, dailyNotePath, fillTemplate, linkedDay, parentFolders, parseDailyNoteSettings, parseTemplateFormats, stripFrontmatter,
} from '../src/dailyNotes';

const flat = parseDailyNoteSettings('{"folder":"","format":"YYYY-MM-DD","template":"Daily Note Template"}');
const nested = parseDailyNoteSettings('{"folder":"Journal/","format":"YYYY/MM/YYYY-MM-DD"}');

test('settings fall back to the defaults', () => {
	const defaults = { folder: '', format: 'YYYY-MM-DD', template: '' };
	assert.deepEqual(parseDailyNoteSettings(null), defaults);
	assert.deepEqual(parseDailyNoteSettings('not json'), defaults);
	assert.deepEqual(parseDailyNoteSettings('{"format":""}'), defaults);
	assert.equal(nested.folder, 'Journal');
});

test('paths without folders', () => {
	assert.equal(dailyNotePath(flat, moment([2026, 11, 16])), '2026-12-16.md');
	assert.equal(dailyNoteDay(flat, '2026-12-16.md'), '2026-12-16');
	assert.equal(dailyNoteDay(flat, '2026-12-16 notes.md'), null);
	assert.equal(dailyNoteDay(flat, '2026-02-30.md'), null);
	assert.equal(dailyNoteDay(flat, 'Ideas/2026-12-16.md'), null);
	assert.equal(dailyNoteDay(flat, '2026-12-16.canvas'), null);
});

test('paths with folders in the setting and the format', () => {
	assert.equal(dailyNotePath(nested, moment([2026, 0, 5])), 'Journal/2026/01/2026-01-05.md');
	assert.equal(dailyNoteDay(nested, 'Journal/2026/01/2026-01-05.md'), '2026-01-05');
	assert.equal(dailyNoteDay(nested, 'Journal/2026/02/2026-01-05.md'), null);
	assert.equal(dailyNoteDay(nested, '2026/01/2026-01-05.md'), null);
	assert.equal(dailyNoteDay(nested, 'Journal/2026-01-05.md'), null);
});

test('links by path or by name', () => {
	assert.equal(linkedDay(flat, '2026-12-16'), '2026-12-16');
	assert.equal(linkedDay(flat, '2026-12-16.md'), '2026-12-16');
	assert.equal(linkedDay(nested, '2026-12-16'), '2026-12-16');
	assert.equal(linkedDay(nested, 'Journal/2026/12/2026-12-16'), '2026-12-16');
	assert.equal(linkedDay(nested, 'Other/2026-12-16'), null);
	assert.equal(linkedDay(flat, '2026-13-40'), null);
	assert.equal(linkedDay(parseDailyNoteSettings('{"format":"YYYY/MM/DD"}'), '16'), null);
});

test('templates use the note\'s day, not today', () => {
	const template = '---\ntags: journal/{{date:YYYY/MM/DD}}\n---\n# {{title}}\n{{date}} {{time}} {{ time:H }} {{DATE:dddd}}';
	const formats = parseTemplateFormats(null);
	const filled = fillTemplate(template, moment([2025, 2, 9]), '2025-03-09', formats, moment([2026, 11, 16, 14, 5]));
	assert.equal(filled, '---\ntags: journal/2025/03/09\n---\n# 2025-03-09\n2025-03-09 14:05 14 Sunday');
});

test('plain {{date}} and {{time}} use the Templates plugin\'s formats', () => {
	const formats = parseTemplateFormats('{"dateFormat":"DD.MM.YYYY","timeFormat":"h:mm a"}');
	const filled = fillTemplate('{{date}} {{time}} {{date:YYYY}}', moment([2025, 2, 9]), '', formats, moment([2026, 11, 16, 14, 5]));
	assert.equal(filled, '09.03.2025 2:05 pm 2025');
	assert.deepEqual(parseTemplateFormats('{"dateFormat":""}'), { date: 'YYYY-MM-DD', time: 'HH:mm' });
});

test('parent folders', () => {
	assert.deepEqual(parentFolders('Journal/2026/01/2026-01-05.md'), ['Journal', 'Journal/2026', 'Journal/2026/01']);
	assert.deepEqual(parentFolders('2026-01-05.md'), []);
});

test('frontmatter is removed', () => {
	assert.equal(stripFrontmatter('---\ntags: journal/2026/12/16\n---\nBody'), 'Body');
	assert.equal(stripFrontmatter('---\n---\nMorning\n\n---\nEvening'), 'Morning\n\n---\nEvening');
	assert.equal(stripFrontmatter('No frontmatter\n---\n'), 'No frontmatter\n---\n');
});
