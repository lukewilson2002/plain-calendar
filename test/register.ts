// Loaded with `node --import` before the tests.
// The `obsidian` package has types only, so it maps to a small stub.
// Source files import each other without extensions, as esbuild allows, so `.ts` is added here.
import { registerHooks } from 'node:module';

const stubUrl = new URL('./obsidian-stub.ts', import.meta.url).href;

registerHooks({
	resolve(specifier, context, nextResolve) {
		if (specifier === 'obsidian') return { url: stubUrl, shortCircuit: true };
		if (specifier.startsWith('.') && !/\.[cm]?[jt]s$/.test(specifier)) {
			return nextResolve(`${specifier}.ts`, context);
		}
		return nextResolve(specifier, context);
	},
});
