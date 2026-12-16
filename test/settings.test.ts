import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_SETTINGS, normalizeSettings } from '../src/settings';

test('valid saved settings are kept', () => {
	const saved = {
		firstDayOfWeek: 'monday', view: 'week', show: { daily: false, all: true, allBy: 'modified', mentions: true },
	};
	assert.deepEqual(normalizeSettings(saved), saved);
});

test('missing or invalid settings get the defaults', () => {
	assert.deepEqual(normalizeSettings(null), DEFAULT_SETTINGS);
	const invalid = { firstDayOfWeek: 'someday', view: 'decade', show: { daily: 'yes', allBy: 'updated' } };
	assert.deepEqual(normalizeSettings(invalid), DEFAULT_SETTINGS);
});
