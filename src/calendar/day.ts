import { MarkdownRenderer } from 'obsidian';
import type { TFile } from 'obsidian';
import { stripFrontmatter } from '../dailyNotes';
import { dayKey } from '../dates';
import type { CalendarItem } from '../noteSources';
import type { DayAction, RenderContext } from './Calendar';
import { makeExcerpt } from './excerpt';
import type { Excerpt } from './excerpt';
import { renderItemList } from './items';

/**
 * The daily note, then the day's action, such as "Create daily note", then the other notes with excerpts.
 * If there are other notes, the daily note starts collapsed so they stay in sight.
 */
export function renderDay(el: HTMLElement, ctx: RenderContext): void {
	const key = dayKey(ctx.date);
	const items = ctx.items(ctx.date);
	const daily = items.find((item) => item.isDailyNote);
	const others = items.filter((item) => item !== daily);
	if (daily) void renderDailyNote(el.createDiv('pc-day-note'), daily, key, ctx, others.length > 0);

	const action = ctx.dayAction(ctx.date, items);
	if (action) renderAction(el, action);

	if (others.length) {
		renderItemList(el, others, key, ctx, excerptRenderer(el, ctx));
	} else if (!daily && !action) {
		el.createDiv({ cls: 'pc-empty', text: 'No notes' });
	}
}

function renderAction(el: HTMLElement, action: DayAction): void {
	const button = el.createEl('button', { cls: 'pc-day-action', text: action.label });
	button.dataset.focusKey = 'day-action';
	button.addEventListener('click', () => {
		button.disabled = true;
		void action.run().finally(() => {
			button.disabled = false;
		});
	});
}

async function renderDailyNote(
	el: HTMLElement, item: CalendarItem, key: string, ctx: RenderContext, canCollapse: boolean,
): Promise<void> {
	const path = item.file.path;
	ctx.noteButton(el.createDiv('pc-day-note-title'), item, `note:${key}:${path}`);
	const clip = el.createDiv('pc-day-note-clip');
	const body = clip.createDiv('markdown-rendered');
	if (canCollapse) addExpandButton(el, clip, body, path, ctx);
	// Ticking a task here would not change the note, so the tick is blocked.
	body.on('click', 'input[type="checkbox"]', (evt) => evt.preventDefault());
	body.on('click', 'a.internal-link', (evt, link) => {
		evt.preventDefault();
		ctx.openLink(linkTarget(link), path, evt);
	});
	body.on('mouseover', 'a.internal-link', (evt, link) => {
		ctx.hoverLink(evt, link, linkTarget(link), path);
	});
	try {
		const markdown = await ctx.app.vault.cachedRead(item.file);
		if (!ctx.isCurrent()) return;
		await MarkdownRenderer.render(ctx.app, stripFrontmatter(markdown), body, path, ctx.component);
		if (ctx.isCurrent()) ctx.restoreScroll();
	} catch {
		// If the note was deleted after the draw, the refresh that follows removes it.
	}
}

function linkTarget(link: HTMLElement): string {
	return link.getAttr('data-href') ?? link.getAttr('href') ?? '';
}

/** Keeps the note to its first few lines until it is expanded. If it is short enough to fit, there is no button. */
function addExpandButton(el: HTMLElement, clip: HTMLElement, body: HTMLElement, path: string, ctx: RenderContext): void {
	const button = el.createEl('button', { cls: 'pc-plain pc-day-note-toggle' });
	button.dataset.focusKey = `expand:${path}`;
	const update = () => {
		const expanded = ctx.expanded.has(path);
		clip.toggleClass('is-collapsed', !expanded);
		const isCut = !expanded && body.offsetHeight > clip.clientHeight + 1;
		clip.toggleClass('is-cut', isCut);
		button.toggle(expanded || isCut);
		button.setText(expanded ? 'Show less' : 'Show more');
		button.setAttr('aria-expanded', String(expanded));
	};
	button.addEventListener('click', () => {
		if (!ctx.expanded.delete(path)) ctx.expanded.add(path);
		update();
	});
	// The height changes when the Markdown or its images load, and when the calendar is resized.
	const observer = new ResizeObserver(update);
	observer.observe(body);
	ctx.component.register(() => observer.disconnect());
	update();
}

/** Excerpts already made. Without them, every redraw would blank the excerpts while the notes are read again. */
const excerptCache = new WeakMap<TFile, { source: string; excerpt: Excerpt }>();

/**
 * Returns a function that adds an excerpt to a row.
 * A day can hold thousands of notes, such as after an import, so each is read only when it is nearly in sight.
 */
function excerptRenderer(el: HTMLElement, ctx: RenderContext): (row: HTMLElement, item: CalendarItem) => void {
	const loaders = new Map<Element, () => Promise<void>>();
	const observer = new IntersectionObserver((entries) => {
		for (const { isIntersecting, target } of entries) {
			if (!isIntersecting) continue;
			observer.unobserve(target);
			void loaders.get(target)?.();
		}
	}, { root: el.closest('.pc-body'), rootMargin: '200px' });
	ctx.component.register(() => observer.disconnect());

	return (row, { file }) => {
		if (file.extension !== 'md') return;
		const mention = ctx.findMention(file, ctx.date);
		const source = `${file.stat.mtime} ${mention?.start ?? ''}`;
		const cached = excerptCache.get(file);
		if (cached?.source === source) {
			renderExcerpt(row, cached.excerpt);
			return;
		}
		loaders.set(row, async () => {
			try {
				const excerpt = makeExcerpt(await ctx.app.vault.cachedRead(file), mention);
				excerptCache.set(file, { source, excerpt });
				if (!ctx.isCurrent()) return;
				renderExcerpt(row, excerpt);
				ctx.restoreScroll();
			} catch {
				// If the note was deleted after the draw, the refresh that follows removes it.
			}
		});
		observer.observe(row);
	};
}

function renderExcerpt(row: HTMLElement, { before, match, after }: Excerpt): void {
	if (!before && !match) return;
	const el = row.createDiv({ cls: 'pc-excerpt', text: before });
	// A click on the excerpt acts like a click on the note's title, including Cmd/Ctrl-click for a new tab.
	el.addEventListener('click', (evt) => row.querySelector('.pc-note')?.dispatchEvent(new MouseEvent('click', evt)));
	if (match) el.createEl('mark', { text: match });
	el.appendText(after);
}
