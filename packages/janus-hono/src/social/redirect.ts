/**
 * Where the social callback sends the visitor: the core's `returnTo` check
 * run again as a backstop, and the `?socialError=<code>` a refusal adds.
 */

import { isReturnTo } from '@softistx/janus';

/** `value` when it is a path of this site (the core's `isReturnTo`), else `fallback`. */
export function localPathOr(value: unknown, fallback: string): string {
	return isReturnTo(value) ? value : fallback;
}

/** `path` with `socialError=<code>` in its query, before any fragment. No URL parsing: it would normalise `/.//x` into `//x`. */
export function withSocialError(path: string, code: string): string {
	const hash = path.indexOf('#');
	const head = hash === -1 ? path : path.slice(0, hash);
	const tail = hash === -1 ? '' : path.slice(hash);
	const joined = head.includes('?') ? '&' : '?';
	return `${head}${joined}socialError=${encodeURIComponent(code)}${tail}`;
}
