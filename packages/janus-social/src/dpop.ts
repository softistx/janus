/**
 * DPoP (RFC 9449) for the code exchange: a fresh, non-extractable key pair per
 * exchange (the tokens are read once, for the ID token, so nothing persists),
 * and one retry when the server asks for its nonce.
 */

import * as oauth from 'oauth4webapi';
import type { DpopAlgorithm, OidcSecurityOptions } from './options';

/** The algorithm `dpop` asks for, or `undefined` when DPoP is off. */
export function dpopAlgorithm(
	dpop: OidcSecurityOptions['dpop'],
): DpopAlgorithm | undefined {
	if (dpop === undefined) return undefined;
	return dpop === true ? 'ES256' : dpop.algorithm;
}

/** A DPoP handle on a key pair made now. */
export async function newHandle(
	algorithm: DpopAlgorithm,
): Promise<oauth.DPoPHandle> {
	const keyPair = await oauth.generateKeyPair(algorithm);
	return oauth.DPoP({}, keyPair);
}

/**
 * Runs `attempt`, and once more when it fails with `use_dpop_nonce`: the
 * handle has kept the server's nonce from that answer, so the second proof
 * carries it. A second refusal propagates.
 */
export async function withNonceRetry<T>(attempt: () => Promise<T>): Promise<T> {
	try {
		return await attempt();
	} catch (failure) {
		if (!oauth.isDPoPNonceError(failure)) throw failure;
		return attempt();
	}
}
