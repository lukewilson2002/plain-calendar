// The parts of the `obsidian` module that source files use at runtime.
import moment from 'moment';

export { moment };

export function normalizePath(path: string): string {
	const trimmed = path.replace(/[\\/]+/g, '/').replace(/^\/|\/$/g, '');
	return trimmed === '' ? '/' : trimmed;
}

/** Tests build note records directly, so this is never reached. */
export function getAllTags(): string[] | null {
	return null;
}

/** Lets `settings.ts` load. Tests don't open the settings tab. */
export class PluginSettingTab {}
