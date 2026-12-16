import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeExcerpt } from '../src/calendar/excerpt';

/** Finds `source` in the note, and treats it as a mention that renders as `text`. */
function around(markdown: string, source: string, text: string) {
	const start = markdown.indexOf(source);
	return makeExcerpt(markdown, { start, end: start + source.length, text });
}

test('without a mention, the excerpt is the start of the note as plain text', () => {
	const markdown = '---\ntags: idea\n---\n# Heading\n\n- [ ] Buy **nails** from [[Shop|the shop]]\n> [!note] A [site](https://example.com)\n![[photo.png]]';
	assert.deepEqual(makeExcerpt(markdown, null), { before: 'Heading Buy nails from the shop A site', match: '', after: '' });
});

test('an empty note has an empty excerpt', () => {
	assert.deepEqual(makeExcerpt('---\ntags: idea\n---\n', null), { before: '', match: '', after: '' });
});

test('a mention is shown with its own paragraph', () => {
	const markdown = 'First part.\n\nCome **back** on [[2026-12-24]] - or later.\n\nLast part.';
	assert.deepEqual(around(markdown, '[[2026-12-24]]', '2026-12-24'),
		{ before: 'Come back on ', match: '2026-12-24', after: ' - or later.' });
});

test('a mention right after the properties leaves the properties out', () => {
	assert.deepEqual(around('---\ntags: idea\n---\nSee #journal/2026/12/16', '#journal/2026/12/16', '#journal/2026/12/16'),
		{ before: 'See ', match: '#journal/2026/12/16', after: '' });
});

test('long text before a mention is cut at a word', () => {
	const { before } = around(`${'word '.repeat(40)}[[2026-12-24]]`, '[[2026-12-24]]', 'Christmas Eve');
	assert.match(before, /^…word (?:word )+$/);
	assert.ok(before.length <= 61);
});

test('a mention inside a comment is not shown', () => {
	assert.deepEqual(around('Call the yard %% see [[2026-12-16]] %% tomorrow', '[[2026-12-16]]', '2026-12-16'),
		{ before: 'Call the yard tomorrow', match: '', after: '' });
});
