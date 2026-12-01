/** Reading the `backchannelLogout` option once, at wiring. */

import { parseDuration } from '@softistx/janus';
import { createGuardedFetch } from '@softistx/janus-oauth';
import type { OidcProviderOptions } from '../types';
import type { BackchannelContext } from './logout';

const MAX_RETRIES = 5;
const MAX_CONCURRENCY = 64;
const MAX_LIFETIME_MS = 10 * 60 * 1000;

/** The delivery settings, or `null` when `backchannelLogout` is not set; a `TypeError` for a wrong one. */
export function backchannelOf(
	options: OidcProviderOptions,
): BackchannelContext | null {
	const set = options.backchannelLogout;
	if (set === undefined) return null;
	const retries = set.retries ?? 2;
	if (!Number.isInteger(retries) || retries < 0 || retries > MAX_RETRIES) {
		throw new TypeError(
			`createOidcProvider: backchannelLogout.retries must be a whole number from 0 to ${MAX_RETRIES}`,
		);
	}
	const concurrency = set.concurrency ?? 8;
	if (
		!Number.isInteger(concurrency) ||
		concurrency < 1 ||
		concurrency > MAX_CONCURRENCY
	) {
		throw new TypeError(
			`createOidcProvider: backchannelLogout.concurrency must be a whole number from 1 to ${MAX_CONCURRENCY}`,
		);
	}
	if (set.fetch !== undefined && typeof set.fetch !== 'function') {
		throw new TypeError(
			'createOidcProvider: backchannelLogout.fetch must be a function',
		);
	}
	if (set.now !== undefined && typeof set.now !== 'function') {
		throw new TypeError(
			'createOidcProvider: backchannelLogout.now must be a function',
		);
	}
	const lifetimeMs = parseDuration(
		set.tokenLifetime ?? '2m',
		'backchannelLogout.tokenLifetime',
	);
	if (lifetimeMs > MAX_LIFETIME_MS) {
		throw new TypeError(
			"createOidcProvider: backchannelLogout.tokenLifetime must be at most '10m': a logout token is meant to be used at once",
		);
	}
	return {
		fetch:
			set.fetch ??
			(set.allowPrivateAddresses === true
				? (input, init) => fetch(input, init)
				: createGuardedFetch()),
		timeoutMs: parseDuration(set.timeout ?? '5s', 'backchannelLogout.timeout'),
		retries,
		retryDelayMs: parseDuration(
			set.retryDelay ?? '1s',
			'backchannelLogout.retryDelay',
		),
		lifetimeMs,
		concurrency,
		now: set.now ?? (() => new Date()),
	};
}
