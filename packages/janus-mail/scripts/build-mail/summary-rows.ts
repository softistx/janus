/**
 * The summary rows of the plain text. Maizzle 6.1.7 wrote a two-cell table
 * row (`Device`, `{{ device }}`) as one text line, `Device {{ device }}`; 6.3.2
 * makes each cell a paragraph of its own. The e-mails ship the one-line rows,
 * so `joinRows` reads the rows from the HTML (a `<tr>` of exactly two `<td>`)
 * and folds each pair of paragraphs it finds back into a line.
 */
import { decodeEntities } from './entities';

/** A cell holds no further cell, row or table, so a layout table around the row never matches. */
const CELL = String.raw`((?:(?!<(?:td|tr|table)\b)[\s\S])*?)`;
const ROW = new RegExp(
	String.raw`<tr\b[^>]*>\s*<td\b[^>]*>${CELL}</td>\s*<td\b[^>]*>${CELL}</td>\s*</tr>`,
	'gi',
);

const cellText = (html: string): string =>
	decodeEntities(html.replace(/<[^>]*>/g, ''))
		.replace(/\s+/g, ' ')
		.trim();

/** The two-cell rows of the HTML, each as its `label` and its `value`. */
export function rowsOf(html: string): { label: string; value: string }[] {
	return [...html.matchAll(ROW)]
		.map((m) => ({ label: cellText(m[1] ?? ''), value: cellText(m[2] ?? '') }))
		.filter((row) => row.label !== '' && row.value !== '');
}

/**
 * The text with each `label\nvalue` paragraph that is a row of the HTML
 * folded into `label value`, and consecutive rows gathered in one paragraph.
 */
export function joinRows(text: string, html: string): string {
	const rows = new Set(rowsOf(html).map((r) => `${r.label}\n${r.value}`));
	if (rows.size === 0) return text;
	const out: string[] = [];
	let previousWasRow = false;
	for (const paragraph of text.trim().split(/\n{2,}/)) {
		const isRow = rows.has(paragraph.trim());
		const line = paragraph.trim().replace('\n', ' ');
		if (isRow && previousWasRow) out[out.length - 1] += `\n${line}`;
		else out.push(isRow ? line : paragraph);
		previousWasRow = isRow;
	}
	return `${out.join('\n\n')}\n`;
}
