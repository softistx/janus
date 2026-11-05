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
		PRINTABLE_ASCII.test(value)
	);
}

/** `path` when it is a local path, else `fallback`. */
export function localPathOr(value: unknown, fallback: string): string {
	return isLocalPath(value) ? value : fallback;
}

/** `path` with `socialError=<code>` in its query, before any fragment. */
export function withSocialError(path: string, code: string): string {
	const url = new URL(path, 'http://local.invalid');
	url.searchParams.set('socialError', code);
	return `${url.pathname}${url.search}${url.hash}`;
}
