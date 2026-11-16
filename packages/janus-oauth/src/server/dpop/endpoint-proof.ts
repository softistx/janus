/** The DPoP proof of a token or pushed authorization request (RFC 9449 §5, §10.1): checked before anything is consumed or stored. */

import { decodeJwt } from 'jose';
import { SKEW_SECONDS, verifyDPoPProof } from '../../dpop/proof';
import { replayKey } from '../../dpop/replay';
import type { DPoPProof } from '../../dpop/types';
import { fail, OAuthError, UseDPoPNonceError } from '../errors';
import type { ServerContext } from '../options';
import type { DPoPContext } from './options';

/** The `DPoP` header of a token or `/par` request, with what its proof must name. */
export interface DPoPRequest {
	/** The `DPoP` header's value, `null` when the request has none. Several headers arrive comma-joined and are refused. */
	readonly proof: string | null;
	/** The request's HTTP method: `POST`. */
	readonly method: string;
	/** The public URL of the endpoint called (token or pushed authorization request). */
	readonly url: string;
}

/** The key outlives the last instant the proof verifies by this much (whole-second `iat`, store rounding). */
const MARGIN_MS = 1000;

/** The nonce a proof carries, unverified: only to pick which accepted nonce to expect. */
function claimedNonce(proof: string): string | undefined {
	try {
		const { nonce } = decodeJwt(proof);
		return typeof nonce === 'string' ? nonce : undefined;
	} catch {
		return undefined;
	}
}

/**
 * Verifies the proof of `dpop` (against `accessToken` when one is given, for a
 * protected-resource request) and spends its `jti` in the replay cache.
 * Throws `invalid_dpop_proof` or `use_dpop_nonce` (a `UseDPoPNonceError`).
 * `ctx.dpop` must be set and `dpop.proof` non-null.
 */
export async function checkedProof(
	ctx: ServerContext,
	settings: DPoPContext,
	dpop: DPoPRequest & { readonly proof: string },
	accessToken?: string,
): Promise<DPoPProof> {
	if (dpop.proof.includes(',')) {
		throw fail('invalid_dpop_proof')(
			'the request has more than one DPoP proof',
		);
	}
	const now = ctx.clock.now();
	const { nonces } = settings;
	const claimed = nonces === null ? undefined : claimedNonce(dpop.proof);
	let proof: DPoPProof;
	try {
		proof = await verifyDPoPProof(dpop.proof, {
			method: dpop.method,
			url: dpop.url,
			now,
			algorithms: settings.algorithms,
			proofLifetime: settings.proofLifetimeMs,
			...(accessToken === undefined ? {} : { accessToken }),
			...(nonces === null
				? {}
				: {
						nonce:
							claimed !== undefined && nonces.accepts(claimed)
								? claimed
								: nonces.current(),
					}),
		});
	} catch (error) {
		if (
			nonces !== null &&
			error instanceof OAuthError &&
			error.code === 'use_dpop_nonce'
		) {
			throw new UseDPoPNonceError(error.message, nonces.current());
		}
		throw error;
	}
	if (settings.replay !== null) {
		const expiresAt = new Date(
			(proof.iat + SKEW_SECONDS) * 1000 + settings.proofLifetimeMs + MARGIN_MS,
		);
		if (
			!(await settings.replay.spend(replayKey(proof.jkt, proof.jti), expiresAt))
		) {
			throw fail('invalid_dpop_proof')('the proof was already used');
		}
	}
	return proof;
}

/**
 * The thumbprint (`jkt`) of the key a token or `/par` request proves, or `undefined`
 * when `dpop` is unset on the server or the request carries no proof. Throws
 * `invalid_dpop_proof` or `use_dpop_nonce` (a `UseDPoPNonceError`), and spends
 * the proof's `jti` in the replay cache, so call it before anything is consumed.
 */
export async function endpointProofJkt(
	ctx: ServerContext,
	dpop: DPoPRequest | undefined,
): Promise<string | undefined> {
	const settings = ctx.dpop;
	if (settings === null || dpop === undefined) return undefined;
	const { proof } = dpop;
	if (proof === null) return undefined;
	const { jkt } = await checkedProof(ctx, settings, { ...dpop, proof });
	return jkt;
}
