import { SocialError } from '../../errors/janus-error';

/** Longer than any path the application means to come back to. */
const MAX_LENGTH = 2048;

/** Printable ASCII only: no control character (C0 or C1), no non-ASCII look-alike of `/` or `\\`. */
const PRINTABLE_ASCII = /^[\u0020-\u007e]+$/;

/**
 * No empty and no `.` or `..` segment before the query or fragment: a browser
 * reads `/.//evil.test` as `//evil.test`. A trailing `/` is fine.
 */
function hasPlainSegments(value: string): boolean {
	const path = value.split(/[?#]/, 1)[0] ?? '';
	const segments = path.split('/').slice(1);
	return segments.every(
		(segment, index) =>
			segment !== '.' &&
			segment !== '..' &&
			(segment !== '' || index === segments.length - 1),
	);
}

/**
 * Whether `value` is a `returnTo` the core accepts: a path of this site. It
 * starts with a single `/`, is at most 2048 characters of printable ASCII
 * (no control character, C1 included, no look-alike of `/`), and holds no
 * `//`-start, no backslash and no empty, `.` or `..` segment, so no browser
 * reads it as another origin: `//evil.test`, `/\evil.test`, `/.//evil.test`
 * and `https://evil.test` all fail. A query and a fragment are fine.
 *
 * Run it again before redirecting to a `returnTo` taken from anywhere.
 */
export function isReturnTo(value: unknown): value is string {
	return (
		typeof value === 'string' &&
		value.length > 0 &&
		value.length <= MAX_LENGTH &&
		value.startsWith('/') &&
		!value.startsWith('//') &&
		!value.includes('\\') &&
		PRINTABLE_ASCII.test(value) &&
		hasPlainSegments(value)
	);
}

/**
 * The `returnTo` of a flow: a path of this site the visitor comes back to,
 * or `null` for none (see `isReturnTo`). Checked at the start, before
 * anything is issued; `RETURN_TO_INVALID` otherwise.
 */
export function checkReturnTo(returnTo: unknown, where: string): string | null {
	if (returnTo === undefined || returnTo === null) return null;
	if (!isReturnTo(returnTo)) {
		throw new SocialError(
			'RETURN_TO_INVALID',
			`${where}: returnTo must be a path of this site — starting with a single "/", with no "\\", no empty or "." segment and no scheme`,
		);
	}
	return returnTo;
}
