/** Stateless server nonces for DPoP (RFC 9449 §8): an HMAC of the issuer and a time window. */

import { createHmac, timingSafeEqual } from 'node:crypto';
import { type Clock, systemClock } from '@softistx/janus';

/** The nonce a server hands out, and the check of the one a proof carries. */
export interface DPoPNonces {
	/** The nonce to send in `DPoP-Nonce`. */
	current(): string;
	/** Whether `nonce` is the current window's or the previous one's. */
	accepts(nonce: string): boolean;
}

const DEFAULT_WINDOW_MS = 5 * 60_000;

/**
 * Nonces derived from `secret`: `base64url(HMAC-SHA256(secret, issuer|window))`
 * where `window` is the time divided by the window length. Nothing is stored:
 * every instance with the same secret agrees. The current and the previous
 * window are accepted, so a nonce lives between one and two windows. A nonce
 * of another issuer, or from two windows back, is refused.
 */
export function createDPoPNonces(options: {
	readonly secret: string;
	readonly issuer: string;
	/** The window length in milliseconds. Default 5 minutes. */
	readonly window?: number;
	readonly clock?: Clock;
}): DPoPNonces {
	if (typeof options.secret !== 'string' || options.secret === '') {
		throw new TypeError('createDPoPNonces: secret must not be empty');
	}
	if (typeof options.issuer !== 'string' || options.issuer === '') {
		throw new TypeError('createDPoPNonces: issuer must not be empty');
	}
	const window = options.window ?? DEFAULT_WINDOW_MS;
	if (!Number.isFinite(window) || window <= 0) {
		throw new TypeError(
			'createDPoPNonces: window must be a positive number of milliseconds',
		);
	}
	const clock = options.clock ?? systemClock;
	const at = (index: number): string =>
		createHmac('sha256', options.secret)
			.update(`${options.issuer}|${index}`)
			.digest('base64url');
	const index = (): number => Math.floor(clock.now().getTime() / window);
	return {
		current: () => at(index()),
		accepts(nonce) {
			const given = Buffer.from(nonce);
			const now = index();
			return [now, now - 1].some((candidate) => {
				const expected = Buffer.from(at(candidate));
				return (
					expected.length === given.length && timingSafeEqual(expected, given)
				);
			});
		},
	};
}
