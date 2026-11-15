/** The token and request lifetimes, checked once at wiring time. */

import { parseDuration } from '@softistx/janus';
import type { OAuthLifetimes } from './options';

/** The lifetimes every flow reads, in milliseconds. */
export interface ResolvedLifetimes {
	readonly codeMs: number;
	readonly requestMs: number;
	readonly accessTokenMs: number;
	readonly refreshMs: number;
	readonly refreshMaxMs: number;
}

/** Parses the lifetimes with their defaults; a `TypeError` for a bad one. */
export function resolveLifetimes(lifetimes: OAuthLifetimes): ResolvedLifetimes {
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
	};
}
