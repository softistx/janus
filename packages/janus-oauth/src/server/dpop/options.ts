/** The DPoP options (RFC 9449), checked once at wiring time. */

import { type Duration, parseDuration, systemClock } from '@softistx/janus';
import { createDPoPNonces, type DPoPNonces } from '../../dpop/nonce';
import type { DPoPReplayCache } from '../../dpop/replay';
import {
	DEFAULT_DPOP_ALGORITHMS,
	DPOP_ALGORITHMS,
	type DPoPAlgorithm,
} from '../../dpop/types';
import {
	checkRequirement,
	type OAuthClientRequirement,
} from '../client-requirement';
import type { OAuthServerOptions } from '../options';

/** `createOAuthServer({ dpop })`: turns on DPoP sender-constrained tokens. */
export interface OAuthDPoPOptions {
	/** Accepted proof algorithms. Default `['ES256', 'EdDSA']`. */
	readonly algorithms?: readonly DPoPAlgorithm[];
	/** How old a proof may be. Default `'60s'`. */
	readonly proofLifetime?: Duration;
	/**
	 * Refuse every access token request without a proof. Default `false`. A
	 * function decides per client (`true` requires, `false` exempts that client
	 * from the server-wide requirement); a client's own `dpopBoundAccessTokens`
	 * still adds it.
	 */
	readonly required?: OAuthClientRequirement;
	/** Turns on stateless server nonces, keyed by `secret`. */
	readonly nonce?: { readonly secret: string };
	/**
	 * Where spent proofs (`jti`) are remembered. Required unless `nonce` is set
	 * (a nonce already limits a proof's life): `createMemoryDPoPReplayCache()`
	 * for a single instance, or the Mongo cache of `janus-oauth-mongo`.
	 */
	readonly replay?: DPoPReplayCache;
}

/** What the DPoP flows read from the server context. */
export interface DPoPContext {
	readonly algorithms: readonly DPoPAlgorithm[];
	/** How old a proof may be, in milliseconds. */
	readonly proofLifetimeMs: number;
	readonly required: OAuthClientRequirement;
	/** The nonces, or `null` when they are off. */
	readonly nonces: DPoPNonces | null;
	/** The replay cache, or `null` when none was given (nonces only). */
	readonly replay: DPoPReplayCache | null;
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
	if (dpop.replay === undefined && dpop.nonce === undefined) {
		throw new TypeError(
			'createOAuthServer: dpop needs dpop.replay (createMemoryDPoPReplayCache() for a single instance, or the Mongo cache of janus-oauth-mongo) unless dpop.nonce is set',
		);
	}
	return {
		algorithms,
		proofLifetimeMs: parseDuration(
			dpop.proofLifetime ?? '60s',
			'dpop.proofLifetime',
		),
		required: checkRequirement(dpop.required, 'dpop.required'),
		nonces:
			secret === undefined
				? null
				: createDPoPNonces({
						secret,
						issuer: options.issuer,
						clock: options.clock ?? systemClock,
					}),
		replay: dpop.replay ?? null,
	};
}
