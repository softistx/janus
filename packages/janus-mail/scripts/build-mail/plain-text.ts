/**
 * The plain-text parts of the built e-mails, tidied after `maizzle build`.
 *
 * `@softistx/mail-ui` and `@softistx/mail-presets` write one source for the
 * HTML and the text, so the text carries what only the HTML needs: the
 * header's brand name and the kind badge's glyph (both before the title), and
 * the "If the button does not work, open this link:" paragraph, which repeats
 * the action link in a part that has no button. `tidyText` drops these, from
 * the structure rather than the wording, so every locale is covered:
 *
 * - a paragraph that is only the brand placeholder, or only a glyph (no
 *   letter or digit), among the first three paragraphs;
 * - a paragraph of a label line and an address line (`{{ link }}` or a URL)
 *   whose address already stands alone in a paragraph above.
 */
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { brokenLinkLines } from './broken-links';
import { decodeEntities } from './entities';
import { joinRows } from './summary-rows';

const BRAND = /^\{\{\s*brand\s*\}\}$/;
const ADDRESS = /^(?:[a-z][\w+.-]*:\S+|\{\{\s*[\w.-]+\s*\}\})$/i;
/** A line with no letter or digit in any script: a glyph such as an arrow or a check. */
const GLYPH = /^[^\p{L}\p{N}{}]+$/u;
/** Paragraphs from the top that may hold the header: the preheader, the brand, the glyph. */
const HEADER = 3;

/** The text without its visual-only header lines and its repeated link (the `brokenLinks` of the HTML, see `broken-links.ts`). */
export function tidyText(
	text: string,
	brokenLinks: ReadonlyMap<string, string> = new Map(),
): string {
	const paragraphs = text.trim().split(/\n{2,}/);
	const kept = paragraphs.filter((paragraph, i) => {
		const line = paragraph.trim();
		return !(i > 0 && i < HEADER && (BRAND.test(line) || GLYPH.test(line)));
	});
	const seen = new Set<string>();
	const result: string[] = [];
	for (const paragraph of kept) {
		const lines = paragraph.split('\n').map((line) => line.trim());
		const [label, address] = lines;
		if (
			lines.length === 2 &&
			address !== undefined &&
			label !== undefined &&
			ADDRESS.test(address) &&
			!ADDRESS.test(label) &&
			seen.has(address)
		) {
			continue;
		}
		if (lines.length === 1 && ADDRESS.test(paragraph.trim())) {
			seen.add(paragraph.trim());
		}
		const broken =
			lines.length === 1
				? brokenLinks.get(paragraph.replace(/\s+/g, ' ').trim())
				: undefined;
		if (broken !== undefined && seen.has(broken)) continue;
		result.push(paragraph);
	}
	return `${result.join('\n\n')}\n`;
}

/**
 * The hidden preheader line of the built HTML (`{{ preheader }}` or the
 * catalogue's sentence), without its filler, or `null` when there is none.
 */
export function preheaderOf(html: string): string | null {
	const hidden = html.match(/<div style="display:\s*none;?">([^<]*)/i)?.[1];
	if (hidden === undefined) return null;
	const line = decodeEntities(hidden)
		.replace(/(?:\s|\u00ad|\u034f|[\u200b-\u200d]|\u2007|\u2060|\ufeff)+/g, ' ')
		.trim();
	return line === '' ? null : line;
}

/**
 * Throws, naming `file`, when the HTML holds a hidden preheader line (its
 * `display:none` div or its filler) that `preheaderOf` cannot read: the text
 * would silently ship without its first paragraph.
 */
export function checkPreheader(file: string, html: string): void {
	const hasHiddenLine = /display:\s*none|&#847;|\u034f/i.test(html);
	if (hasHiddenLine && preheaderOf(html) === null) {
		throw new Error(
			`build-mail: ${file} holds a hidden preheader line that the plain-text tidy cannot read — its markup changed, so the text would lose its first paragraph`,
		);
	}
}

/**
 * Maizzle 6.3.2 keeps the preheader out of the plain text (the line is
 * `data-maizzle-html-only`); 6.1.7 wrote it as the text's first paragraph,
 * which is what the e-mails ship (and what a send's `preheader` replaces).
 * Puts it back above the text, unless the text already starts with it.
 */
export function withPreheader(text: string, html: string): string {
	const preheader = preheaderOf(html);
	if (preheader === null || text.trim().startsWith(preheader)) return text;
	return `${preheader}\n\n${text.trim()}\n`;
}

/** The text of the e-mail's `<h1>` (its title), or `null` when the HTML has none. */
export function titleOf(html: string): string | null {
	const inner = html.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i)?.[1];
	const title = inner
		? decodeEntities(inner.replace(/<[^>]*>/g, ''))
				.replace(/\s+/g, ' ')
				.trim()
		: undefined;
	return title === undefined || title === '' ? null : title;
}

/**
 * The guard of the heuristic: the tidied text must still hold the e-mail's
 * title (the HTML's `<h1>`), or the tidy took too much. Throws, naming `file`.
 */
export function checkTidied(file: string, tidied: string, html: string): void {
	const title = titleOf(html);
	if (title !== null && !tidied.replace(/\s+/g, ' ').includes(title)) {
		throw new Error(
			`build-mail: tidying ${file} dropped its title "${title}" — the plain-text tidy is too greedy for this e-mail`,
		);
	}
}

/** Rewrites every `.txt` under `dir`, in place; throws when a tidied text lost its title. */
export function tidyTexts(dir: string): void {
	for (const entry of readdirSync(dir, { withFileTypes: true })) {
		const path = join(dir, entry.name);
		if (entry.isDirectory()) tidyTexts(path);
		else if (entry.name.endsWith('.txt')) {
			const htmlPath = path.replace(/\.txt$/, '.html');
			const html = existsSync(htmlPath) ? readFileSync(htmlPath, 'utf8') : null;
			const text = readFileSync(path, 'utf8');
			if (html !== null) checkPreheader(path, html);
			const tidied = tidyText(
				html === null ? text : joinRows(withPreheader(text, html), html),
				html === null ? undefined : brokenLinkLines(html),
			);
			if (html !== null) checkTidied(path, tidied, html);
			writeFileSync(path, tidied);
		}
	}
}
