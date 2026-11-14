/**
 * The "If the button does not work, open this link:" paragraphs of the HTML
 * that its source breaks into two lines (the label, a newline, the link).
 * Maizzle 6.1.7 kept that newline in the text, so the tidy saw a label line
 * and an address line and dropped the paragraph when the link already stood
 * alone above; the e-mails whose source has a space instead kept the one-line
 * sentence. 6.3.2 collapses the newline, so the text alone can no longer tell
 * them apart: the HTML is read for it, and what ships stays as it was.
 */
import { decodeEntities } from './entities';

const PARAGRAPH = /<p\b[^>]*>([^<]*?)\s*\n\s*<a\b[^>]*\bhref="([^"]*)"/gi;

/** Each one-line `label address` text of such a paragraph, with its address. */
export function brokenLinkLines(html: string): ReadonlyMap<string, string> {
	const lines = new Map<string, string>();
	for (const [, label = '', href = ''] of html.matchAll(PARAGRAPH)) {
		const text = decodeEntities(label).replace(/\s+/g, ' ').trim();
		const address = decodeEntities(href).trim();
		if (text !== '' && address !== '') lines.set(`${text} ${address}`, address);
	}
	return lines;
}
