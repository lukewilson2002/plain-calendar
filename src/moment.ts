import { moment as obsidianMoment } from 'obsidian';
import type momentFunction from 'moment';

/**
 * Obsidian's `moment` export is the usual `moment` function.
 * If `esModuleInterop` is on, its declared type can't be called, so this gives it the function's own type.
 */
export const moment = obsidianMoment as unknown as typeof momentFunction;
