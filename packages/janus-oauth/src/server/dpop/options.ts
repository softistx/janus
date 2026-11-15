/** The DPoP options (RFC 9449), checked once at wiring time. */

import { type Duration, parseDuration } from '@softistx/janus';
import {
	DEFAULT_DPOP_ALGORITHMS,
	DPOP_ALGORITHMS,
	type DPoPAlgorithm,
} from '../../dpop/types';
import type { OAuthServerOptions } from '../options';

/** `createOAuthServer({ dpop })`: turns on DPoP sender-constrained tokens. */
export interface OAuthDPoPOptions {
	/** Accepted proof algorithms. Default `['ES256', 'EdDSA']`. */
	readonly algorithms?: readonly DPoPAlgorithm[];
	/** How old a proof may be. Default `'60s'`. */
	readonly proofLifetime?: Duration;
	/** Refuse every access token request without a proof. Default `false`. */
	readonly required?: boolean;
	/** Turns on stateless server nonces, keyed by `secret`. */
	readonly nonce?: { readonly secret: string };
}

/** What the DPoP flows read from the server context. */
export interface DPoPContext {
	readonly algorithms: readonly DPoPAlgorithm[];
	/** How old a proof may be, in milliseconds. */
	readonly proofLifetimeMs: number;
	readonly required: boolean;
	/** The nonce secret, or `null` when nonces are off. */
	readonly nonceSecret: string | null;
}

/** The DPoP settings, `null` when `dpop` is unset; a `TypeError` for a bad one. */
export function resolveDPoP(options: OAuthServerOptions): DPoPContext | null {
	const dpop = options.dpop;
	if (dpop === undefined) return null;
	const algorithms = dpop.algorithms ?? DEFAULT_DPOP_ALGORITHMS;
	if (algorithms.length === 0) {
		throw new TypeError('createOAuthServer: dpop.algorithms must not be empty');
	}
	for (const alg of algorithms) {
		if (!DPOP_ALGORITHMS.includes(alg)) {
			throw new TypeError(
				`createOAuthServer: dpop.algorithms has an unknown algorithm "${String(alg)}"`,
			);
		}
	}
	const secret = dpop.nonce?.secret;
	if (
		dpop.nonce !== undefined &&
		(typeof secret !== 'string' || secret === '')
	) {
		throw new TypeError(
			'createOAuthServer: dpop.nonce.secret must not be empty',
		);
	}
	return {
		algorithms,
		proofLifetimeMs: parseDuration(
			dpop.proofLifetime ?? '60s',
			'dpop.proofLifetime',
		),
		required: dpop.required === true,
		nonceSecret: secret ?? null,
	};
}
