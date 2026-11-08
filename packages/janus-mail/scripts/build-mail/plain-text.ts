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
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const BRAND = /^\{\{\s*brand\s*\}\}$/;
const ADDRESS = /^(?:[a-z][\w+.-]*:\S+|\{\{\s*[\w.-]+\s*\}\})$/i;
/** A line with no letter or digit in any script: a glyph such as an arrow or a check. */
const GLYPH = /^[^\p{L}\p{N}{}]+$/u;
/** Paragraphs from the top that may hold the header: the preheader, the brand, the glyph. */
const HEADER = 3;

/** The text without its visual-only header lines and its repeated link. */
export function tidyText(text: string): string {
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
		result.push(paragraph);
	}
	return `${result.join('\n\n')}\n`;
}

/** Rewrites every `.txt` under `dir`, in place. */
export function tidyTexts(dir: string): void {
	for (const entry of readdirSync(dir, { withFileTypes: true })) {
		const path = join(dir, entry.name);
		if (entry.isDirectory()) tidyTexts(path);
		else if (entry.name.endsWith('.txt')) {
			writeFileSync(path, tidyText(readFileSync(path, 'utf8')));
		}
	}
}
