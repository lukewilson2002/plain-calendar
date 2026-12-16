import { stripFrontmatter } from '../dailyNotes';

/** Text in a note that names a day, such as a link to that day's daily note. Offsets are into the whole file. */
export interface Mention {
	start: number;
	end: number;
	/** How the text reads once rendered, such as a link's display text. */
	text: string;
}

/** Plain text from a note. `match` is the mention to highlight, or empty if there is none. */
export interface Excerpt {
	before: string;
	match: string;
	after: string;
}

const MAX_LENGTH = 400;
const MAX_LENGTH_BEFORE_MATCH = 60;
/** Enough source text to fill an excerpt after Markdown syntax is removed. */
const MAX_SOURCE_LENGTH = 2000;
/** Private-use characters that mark the mention while the text around it is cleaned up. */
const MATCH_START = '\uE000';
const MATCH_END = '\uE001';

/** If there is a mention, the excerpt is the paragraph around it. Otherwise it is the start of the note. */
export function makeExcerpt(markdown: string, mention: Mention | null): Excerpt {
	const body = stripFrontmatter(markdown);
	if (!mention) {
		return { before: plainText(body.slice(0, MAX_SOURCE_LENGTH)).slice(0, MAX_LENGTH), match: '', after: '' };
	}
	const bodyStart = markdown.length - body.length;
	const start = Math.max(bodyStart, markdown.lastIndexOf('\n\n', mention.start), mention.start - MAX_SOURCE_LENGTH);
	const nextBreak = markdown.indexOf('\n\n', mention.end);
	const end = Math.min(nextBreak === -1 ? markdown.length : nextBreak, mention.end + MAX_SOURCE_LENGTH);
	const text = plainText(
		markdown.slice(start, mention.start) + MATCH_START + mention.text + MATCH_END + markdown.slice(mention.end, end),
	);
	const matchStart = text.indexOf(MATCH_START);
	const matchEnd = text.indexOf(MATCH_END);
	// If the mention is inside a comment, it was removed along with the comment.
	if (matchStart === -1 || matchEnd === -1) return makeExcerpt(markdown, null);
	return {
		before: shortenStart(text.slice(0, matchStart)),
		match: text.slice(matchStart + MATCH_START.length, matchEnd),
		after: text.slice(matchEnd + MATCH_END.length).slice(0, MAX_LENGTH),
	};
}

function shortenStart(text: string): string {
	if (text.length <= MAX_LENGTH_BEFORE_MATCH) return text;
	return `…${text.slice(-MAX_LENGTH_BEFORE_MATCH).replace(/^\S*\s/, '')}`;
}

/** Removes the Markdown syntax that is common in notes, and joins everything onto one line. */
function plainText(markdown: string): string {
	return markdown
		.replace(/%%[\s\S]*?%%|<!--[\s\S]*?-->/g, '')
		.replace(/^\s*(?:```|~~~).*$/gm, '')
		.replace(/!\[\[[^\]]*\]\]|!\[[^\]]*\]\([^)]*\)/g, '')
		.replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, '$1')
		.replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
		.replace(/^\s*(?:>\s*)+(?:\[![^\]]*\][+-]?)?/gm, '')
		.replace(/^\s*(?:#{1,6}|[-*+]|\d+[.)])\s+(?:\[.\]\s+)?/gm, '')
		.replace(/^\s*(?:-{3,}|\*{3,})\s*$/gm, '')
		.replace(/\*+|__|~~|==|`/g, '')
		.replace(/\s+/g, ' ')
		.trim();
}
