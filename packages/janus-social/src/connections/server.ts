/**
 * The authorization server of a connection: its discovered metadata and the
 * way to check a signature against its keys. S5 (the ID token) calls this.
 */

import { type Clock, systemClock } from '@softistx/janus';
import * as oauth from 'oauth4webapi';
import { inStep } from '../failure';
import type { SocialFetch } from '../options';
import { transport } from '../transport';
import { LARGE_MAX_BYTES } from './body-limit';
import { discoverIssuer } from './discovery';
import { type GuardedFetchOptions, guardedFetch } from './guarded-fetch';
import { createIssuerCache, type IssuerCacheOptions } from './issuer-cache';
import type { OidcConnection } from './types';
import type { AllowUrl } from './url-policy';

export interface ServerOptions {
	/** The `fetch` to call once a request passes the guard; the global one when absent. */
	readonly fetch?: SocialFetch;
	/** Milliseconds per request, body included. Default 10 000. */
	readonly timeout?: number;
	/** Narrows the URL policy; it can never widen it. */
	readonly allowUrl?: AllowUrl;
	/** Resolves a host to all its addresses; `node:dns` by default. */
	readonly resolveHost?: GuardedFetchOptions['resolveHost'];
	readonly cache?: IssuerCacheOptions;
	/** The time of the cache; the system clock when absent. */
	readonly clock?: Clock;
}

/** What a connection's issuer gave, valid until the metadata cache drops it. */
export interface ConnectionServer {
	/**
	 * The discovered metadata, every endpoint already through the URL policy.
	 * **The same object** until the metadata is refetched (1 h): oauth4webapi
	 * keys its key cache on this object's identity, so always pass this one.
	 */
	readonly as: oauth.AuthorizationServer;
	/**
	 * Request options for oauth4webapi calls to this server's endpoints: the
	 * guarded fetch (64 KiB cap) and the timeout.
	 */
	readonly http: ReturnType<typeof transport>;
	/**
	 * Checks the signature of the ID token in `ref` (the token response that
	 * `processAuthorizationCodeResponse` returned) against the issuer's keys,
	 * fetched through the guard (256 KiB cap). oauth4webapi keeps the key set
	 * per `as`: an unknown `kid` refetches it only when the kept set is 60 s
	 * old or more, and a set 300 s old or more is never used.
	 */
	verifySignature(ref: Response): Promise<void>;
}

/** Looks up a connection's server: cached per issuer, one lookup in flight at a time. */
export type ConnectionServers = (
	connection: Pick<OidcConnection, 'issuer'>,
) => Promise<ConnectionServer>;

export function connectionServers(
	options: ServerOptions = {},
): ConnectionServers {
	const guard = {
		...(options.fetch === undefined ? {} : { fetch: options.fetch }),
		...(options.timeout === undefined ? {} : { timeout: options.timeout }),
		...(options.allowUrl === undefined ? {} : { allowUrl: options.allowUrl }),
		...(options.resolveHost === undefined
			? {}
			: { resolveHost: options.resolveHost }),
	};
	// The key set may be larger than metadata, and only it: the cap follows the request.
	const http = transport(guardedFetch(guard), options.timeout);
	const keysHttp = transport(
		guardedFetch({ ...guard, maxBytes: LARGE_MAX_BYTES }),
		options.timeout,
	);
	const cache = createIssuerCache<ConnectionServer>(
		options.clock ?? systemClock,
		options.cache,
	);
	return ({ issuer }) =>
		cache.get(issuer, async () => {
			const as = await discoverIssuer(issuer, http, options.allowUrl);
			return {
				as,
				http,
				verifySignature: (ref) =>
					inStep('the ID token signature', () =>
						oauth.validateApplicationLevelSignature(as, ref, keysHttp),
					),
			};
		});
}
