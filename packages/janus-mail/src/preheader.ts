/**
 * The per-send preheader of the default e-mails.
 *
 * The built e-mails carry the catalogue's preheader twice: the hidden line
 * that opens the HTML's body (`<div style="display:none;">TEXT …filler</div>`)
 * and the first paragraph of the text. A send that passes `{ preheader }`
 * replaces both after the render, so the variables the renderer was given are
 * already filled in. A custom template is never touched: it is given the
 * `preheader` and decides.
 */
import type { Rendered } from '@softistx/mail';

// Temporary, until @softistx/mail-presets#152
/** The hidden line: its text, then only the filler that pads the preview. */
const HIDDEN =
	/(<div style="display:none;">)[^<]*?(?=(?:\s|\u2007|\ufeff|\u034f)*<\/div>)/;

const ESCAPES: Readonly<Record<string, string>> = {
	'&': '&amp;',
	'<': '&lt;',
	'>': '&gt;',
	'"': '&quot;',
};

/** The per-send `preheader`: one line, or `undefined`; a `TypeError` naming the method when it is not a non-blank string. */
export function passedPreheader(
	method: string,
	options: unknown,
): string | undefined {
	const read =
		typeof options === 'object' && options !== null
			? (options as { preheader?: unknown }).preheader
			: undefined;
	if (read === undefined) return undefined;
	if (typeof read !== 'string' || read.trim() === '') {
		throw new TypeError(
			`janusMail.${method}: preheader must be a non-empty string`,
		);
	}
	return read.replace(/\s+/g, ' ').trim();
}

// Temporary, until @softistx/mail-presets#152
/**
 * The default e-mail `name`, rendered, with `preheader` as its preheader, in the HTML
 * (escaped) and in the text. Throws an `Error` when the e-mail holds no hidden
 * line to replace — a defect of the build rather than a wiring mistake.
 */
export function withPreheader(
	name: string,
	rendered: Rendered,
	preheader: string,
): Rendered {
	if (!HIDDEN.test(rendered.html)) {
		throw new Error(
			`janusMail.${name}: the e-mail holds no hidden preheader to replace — rebuild the e-mails`,
		);
	}
	const escaped = preheader.replace(/[&<>"]/g, (char) => ESCAPES[char] ?? char);
	const html = rendered.html.replace(
		HIDDEN,
		(_match, open: string) => `${open}${escaped}`,
	);
	const first = rendered.text.search(/\n\s*\n/);
	const text =
		first === -1 ? preheader : `${preheader}${rendered.text.slice(first)}`;
	return { ...rendered, html, text };
}
