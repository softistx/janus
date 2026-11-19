/**
 * Binding a callback to the connection whose callback URL received it: the
 * defence against an identity provider mix-up (RFC 9207 section 1) for
 * providers that send no `iss` response parameter.
 *
 * The binding is kept beside the parameters, not in them: a query parameter
 * could be written by whoever crafted the callback URL, an entry here only by
 * the application's own callback route.
 */

import { PROVIDER_NAME } from './check';

const WHERE = 'oidcConnections.callback';
const bound = new WeakMap<URLSearchParams, string>();

/**
 * A copy of `callback` bound to connection `id`. Throws a `TypeError` for an
 * `id` that is not a provider name or a `callback` that is not a
 * `URLSearchParams`.
 */
export function bindCallback(id: unknown, callback: unknown): URLSearchParams {
	if (typeof id !== 'string' || !PROVIDER_NAME.test(id)) {
		throw new TypeError(`${WHERE}: the id must be a provider name`);
	}
	if (!(callback instanceof URLSearchParams)) {
		throw new TypeError(
			`${WHERE}: callback must be the URLSearchParams of the callback URL`,
		);
	}
	const copy = new URLSearchParams(callback);
	bound.set(copy, id);
	return copy;
}

/** The connection `callback` was bound to, or `undefined` for one never bound. */
export function connectionOf(callback: URLSearchParams): string | undefined {
	return bound.get(callback);
}
