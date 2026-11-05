/**
 * Where the social callback sends the visitor: the `returnTo` check run again
 * as a backstop, and the `?socialError=<code>` a refusal adds.
 */

/** The core's limit, repeated: longer than any path an application comes back to. */
const MAX_LENGTH = 2048;

/** Printable ASCII only: no control character, no look-alike of `/` or `\`. */
const PRINTABLE_ASCII = /^[ -~]+$/;

/**
 * Whether `value` is a path of this site: a single leading `/`, no `//` start,
 * no `\`, only printable ASCII. The rule `@softistx/janus` applies at `start`,
 * run again here because a redirect is the one place a wrong value costs an
 * open redirect.
 */
export function isLocalPath(value: unknown): value is string {
	return (
		typeof value === 'string' &&
		value.length > 0 &&
		value.length <= MAX_LENGTH &&
		value.startsWith('/') &&
		!value.startsWith('//') &&
		!value.includes('\\') &&
		PRINTABLE_ASCII.test(value) &&
		isPlainPath(value)
	);
}

/**
 * The part before any query or fragment has no empty or dot segment: a
 * browser (or `new URL`) reads `/.//evil.test` as `//evil.test`. A trailing
 * `/` is fine.
 */
function isPlainPath(value: string): boolean {
	const path = value.split(/[?#]/, 1)[0] ?? '';
	const segments = path.split('/').slice(1);
	return segments.every(
		(segment, index) =>
			segment !== '.' &&
			segment !== '..' &&
			(segment !== '' || index === segments.length - 1),
	);
}

/** `path` when it is a local path, else `fallback`. */
export function localPathOr(value: unknown, fallback: string): string {
	return isLocalPath(value) ? value : fallback;
}

/** `path` with `socialError=<code>` in its query, before any fragment. No URL parsing: it would normalise `/.//x` into `//x`. */
export function withSocialError(path: string, code: string): string {
	const hash = path.indexOf('#');
	const head = hash === -1 ? path : path.slice(0, hash);
	const tail = hash === -1 ? '' : path.slice(hash);
	const joined = head.includes('?') ? '&' : '?';
	return `${head}${joined}socialError=${encodeURIComponent(code)}${tail}`;
}
