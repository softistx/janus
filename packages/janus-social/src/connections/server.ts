/**
 * The authorization server of a connection: its discovered metadata and the
 * way to check a signature against its keys, for the ID token checks.
 */

import { type Clock, systemClock } from '@softistx/janus';
import * as oauth from 'oauth4webapi';
import { inStep, providerError } from '../failure';
import type { SocialFetch } from '../options';
import { transport } from '../transport';
import { DEFAULT_MAX_BYTES, LARGE_MAX_BYTES } from './body-limit';
import { discoverIssuer } from './discovery';
import {
	GUARD_TIMEOUT,
	type GuardedFetchOptions,
	guardedFetch,
} from './guarded-fetch';
import { checkIssuer } from './issuer';
import { createIssuerCache, type IssuerCacheSetting } from './issuer-cache';
import { keyFlights } from './key-flights';
import type { OidcConnection } from './types';
import type { AllowUrl } from './url-policy';

export interface ServerOptions {
	/**
	 * The `fetch` to call once a request passes the guard; the global one when
	 * absent. It must honour `init.redirect` (the guard sends `'manual'`) and
	 * `init.signal` (the guard's timeout), like the platform's.
	 */
	readonly fetch?: SocialFetch;
	/** Milliseconds per request, body included. Default 10 000. */
	readonly timeout?: number;
	/** Narrows the URL policy; it can never widen it. */
	readonly allowUrl?: AllowUrl;
	/** Resolves a host to all its addresses; `node:dns` by default. */
	readonly resolveHost?: GuardedFetchOptions['resolveHost'];
	readonly cache?: IssuerCacheSetting;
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

/** What WebCrypto throws for a published key it cannot import or use. */
function isMalformedKey(failure: unknown): boolean {
	return (
		failure instanceof DOMException &&
		(failure.name === 'DataError' ||
			failure.name === 'NotSupportedError' ||
			failure.name === 'OperationError')
	);
}

/** Margin added to the request timeout before a pending lookup stops being shared. */
const PENDING_MARGIN_MS = 5_000;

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
	const clock = options.clock ?? systemClock;
	const flights = keyFlights(clock);
	// Metadata is capped at 64 KiB; the key set and userinfo, known once discovered, at 256 KiB.
	const http = transport(guardedFetch(guard), options.timeout);
	const cache = createIssuerCache<ConnectionServer>(clock, {
		...options.cache,
		pendingMs: (options.timeout ?? GUARD_TIMEOUT) + PENDING_MARGIN_MS,
	});
	return ({ issuer }) => {
		const problems: string[] = [];
		checkIssuer(problems, issuer);
		if (problems.length > 0) {
			return Promise.reject(providerError('discovery', 'refused'));
		}
		return cache.get(issuer, async () => {
			const as = await discoverIssuer(issuer, http, options.allowUrl);
			// The guard compares `url.href`, so the set holds hrefs, not the document's raw strings.
			const large = new Set(
				[as.jwks_uri, as.userinfo_endpoint]
					.filter((value) => value !== undefined)
					.map((value) => new URL(value).href),
			);
			const sized = guardedFetch({
				...guard,
				maxBytes: (url) =>
					large.has(url.href) ? LARGE_MAX_BYTES : DEFAULT_MAX_BYTES,
			});
			const sizedHttp = transport(sized, options.timeout);
			const keys = transport(flights(sized), options.timeout);
			return {
				as,
				http: sizedHttp,
				verifySignature: (ref) =>
					inStep('the ID token signature', async () => {
						try {
							await oauth.validateApplicationLevelSignature(as, ref, keys);
						} catch (failure) {
							// A key the provider published that WebCrypto cannot import is its fault, not a network one.
							if (isMalformedKey(failure)) {
								throw providerError('the ID token signature', 'refused');
							}
							throw failure;
						}
					}),
			};
		});
	};
}
