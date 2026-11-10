/**
 * The per-send preheader of the default e-mails: validated here, then passed
 * to the render as the `preheader` variable, which the presets apply to the
 * HTML's hidden line and to the text's first paragraph. A custom template is
 * given it as well and decides.
 */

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
