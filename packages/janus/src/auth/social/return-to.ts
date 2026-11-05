import { SocialError } from '../../errors/janus-error';

/** Longer than any path the application means to come back to. */
const MAX_LENGTH = 2048;

/** Printable ASCII only: no control character (C0 or C1), no non-ASCII look-alike of `/` or `\\`. */
const PRINTABLE_ASCII = /^[\u0020-\u007e]+$/;

/**
 * The `returnTo` of a flow: a path of this site the visitor comes back to,
 * or `null` for none. It starts with a single `/` and holds no `//`-start, no
 * backslash, and only printable ASCII (no control character, C1 included, no
 * look-alike of `/`), so no browser reads it as another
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
		!PRINTABLE_ASCII.test(returnTo)
	) {
		throw new SocialError(
			'RETURN_TO_INVALID',
			`${where}: returnTo must be a path of this site — starting with a single "/", with no "\\" and no scheme`,
		);
	}
	return returnTo;
}
