/** The token and request lifetimes, checked once at wiring time. */

import { type Duration, parseDuration } from '@softistx/janus';
import type { OAuthStore } from '../store/types';
import type { OAuthLifetimes } from './options';

/** The lifetimes every flow reads, in milliseconds. */
export interface ResolvedLifetimes {
	readonly codeMs: number;
	readonly requestMs: number;
	readonly accessTokenMs: number;
	readonly refreshMs: number;
	readonly refreshMaxMs: number;
	/** `0` when a rotated refresh token is never tolerated. */
	readonly refreshReuseGraceMs: number;
}

/** The longest `refreshReuseGrace`: past it a stolen token has too much room. */
const MAX_REUSE_GRACE_MS = 60_000;

/**
 * `refreshReuseGrace` in milliseconds; `0`, its default, is off. On, it needs a
 * store that counts the tolerated uses.
 */
function resolveReuseGrace(
	value: Duration | undefined,
	store: OAuthStore,
): number {
	if (value === undefined || value === 0) return 0;
	const ms = parseDuration(value, 'lifetimes.refreshReuseGrace');
	if (ms > MAX_REUSE_GRACE_MS) {
		throw new TypeError(
			'createOAuthServer: lifetimes.refreshReuseGrace must not be longer than 60s',
		);
	}
	if (store.claimRefreshReuse === undefined) {
		throw new TypeError(
			'createOAuthServer: lifetimes.refreshReuseGrace needs a store with claimRefreshReuse()',
		);
	}
	return ms;
}

/** Parses the lifetimes with their defaults; a `TypeError` for a bad one. */
export function resolveLifetimes(
	lifetimes: OAuthLifetimes,
	store: OAuthStore,
): ResolvedLifetimes {
	const refreshMs = parseDuration(
		lifetimes.refreshToken ?? '30d',
		'lifetimes.refreshToken',
	);
	const refreshMaxMs = parseDuration(
		lifetimes.refreshTokenMax ?? '90d',
		'lifetimes.refreshTokenMax',
	);
	if (refreshMaxMs < refreshMs) {
		throw new TypeError(
			'createOAuthServer: lifetimes.refreshTokenMax must not be shorter than lifetimes.refreshToken',
		);
	}
	return {
		codeMs: parseDuration(lifetimes.code ?? '60s', 'lifetimes.code'),
		requestMs: parseDuration(lifetimes.request ?? '10m', 'lifetimes.request'),
		accessTokenMs: parseDuration(
			lifetimes.accessToken ?? '1h',
			'lifetimes.accessToken',
		),
		refreshMs,
		refreshMaxMs,
		refreshReuseGraceMs: resolveReuseGrace(lifetimes.refreshReuseGrace, store),
	};
}
