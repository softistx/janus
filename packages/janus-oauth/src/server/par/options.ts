/** The pushed authorization request options (RFC 9126), checked once at wiring time. */

import { parseDuration } from '@softistx/janus';
import type { OAuthLifetimes, OAuthServerOptions } from '../options';

/** `createOAuthServer({ pushedAuthorizationRequests })`: turns on the `/par` endpoint. */
export interface OAuthPushedRequestOptions {
	/**
	 * Refuse an `/authorize` request that does not carry a `request_uri`
	 * pushed to `/par` first. Default `false`; a client can also require it
	 * for itself.
	 */
	readonly required?: boolean;
}

/** What the pushed authorization flows read from the server context. */
export interface ParContext {
	/** Whether every client must push its requests. */
	readonly required: boolean;
	/** How long a pushed request lives, in milliseconds. */
	readonly pushedRequestMs: number;
}

/** The PAR settings, `null` when `pushedAuthorizationRequests` is unset; a `TypeError` for a bad one. */
export function resolvePar(
	options: OAuthServerOptions,
	lifetimes: OAuthLifetimes,
	requestMs: number,
): ParContext | null {
	const par = options.pushedAuthorizationRequests;
	if (par === undefined) return null;
	const pushedRequestMs = parseDuration(
		lifetimes.pushedRequest ?? '60s',
		'lifetimes.pushedRequest',
	);
	if (pushedRequestMs > requestMs) {
		throw new TypeError(
			'createOAuthServer: lifetimes.pushedRequest must not be longer than lifetimes.request',
		);
	}
	return { required: par.required === true, pushedRequestMs };
}
