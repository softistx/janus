/** The `dpop_jkt` authorization parameter (RFC 9449 §10): the key the client will prove at the token endpoint. */

import { type Fail, fail as plainFail } from '../errors';
import type { ServerContext } from '../options';
import { type OAuthParams, param } from '../params';
import { type DPoPRequest, endpointProofJkt } from './endpoint-proof';

/** A base64url SHA-256 thumbprint: 32 bytes, 43 characters, no padding. */
const THUMBPRINT = /^[A-Za-z0-9_-]{43}$/;

/**
 * The request's `dpop_jkt`, or `undefined` when it has none or `dpop` is unset
 * on the server (the parameter is then ignored). A malformed one is
 * `invalid_request`, built by `fail`.
 */
export function dpopJktParam(
	ctx: ServerContext,
	params: OAuthParams,
	fail: Fail,
): string | undefined {
	if (ctx.dpop === null) return undefined;
	const jkt = param(params, 'dpop_jkt', fail('invalid_request'));
	if (jkt === undefined) return undefined;
	if (!THUMBPRINT.test(jkt)) {
		throw fail('invalid_request')(
			'dpop_jkt must be the base64url SHA-256 thumbprint of a JWK (43 characters)',
		);
	}
	return jkt;
}

/**
 * The key a pushed request binds (RFC 9449 §10.1): the one its `DPoP` proof
 * proves, else the `dpop_jkt` it announces. A proof and a `dpop_jkt` that
 * disagree are `invalid_dpop_proof`. Spends the proof, so call it right
 * before the request is stored.
 */
export async function pushedDpopJkt(
	ctx: ServerContext,
	announced: string | undefined,
	dpop: DPoPRequest | undefined,
): Promise<string | undefined> {
	const proven = await endpointProofJkt(ctx, dpop);
	if (proven !== undefined && announced !== undefined && proven !== announced) {
		throw plainFail('invalid_dpop_proof')(
			'dpop_jkt does not match the key of the DPoP proof',
		);
	}
	return proven ?? announced;
}
