import { SocialError } from '../../errors/janus-error';

/** Longer than any path the application means to come back to. */
const MAX_LENGTH = 2048;

// biome-ignore lint/suspicious/noControlCharactersInRegex: control characters are what it refuses
const CONTROL = /[\u0000-\u001f\u007f]/;

/**
 * The `returnTo` of a flow: a path of this site the visitor comes back to,
 * or `null` for none. It starts with a single `/` and holds no `//`-start, no
 * backslash and no control character, so no browser reads it as another
 * origin: `//evil.test`, `/\evil.test` and `https://evil.test` are all
 * `RETURN_TO_INVALID`. Checked at the start, before anything is issued.
 */
export function checkReturnTo(returnTo: unknown, where: string): string | null {
	if (returnTo === undefined || returnTo === null) return null;
	if (
		typeof returnTo !== 'string' ||
		returnTo.length === 0 ||
		returnTo.length > MAX_LENGTH ||
		!returnTo.startsWith('/') ||
		returnTo.startsWith('//') ||
		returnTo.includes('\\') ||
		CONTROL.test(returnTo) ||
		!returnTo.isWellFormed()
	) {
		throw new SocialError(
			'RETURN_TO_INVALID',
			`${where}: returnTo must be a path of this site — starting with a single "/", with no "\\" and no scheme`,
		);
	}
	return returnTo;
}
