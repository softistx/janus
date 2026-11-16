/** The `subject_token` / `actor_token` pairs of a token exchange request (RFC 8693 §2.1) and the checks they share. */

import { fail } from '../errors';
import { type OAuthParams, param } from '../params';

/** The one token type this server accepts and issues: its own access tokens (RFC 8693 §3). */
export const ACCESS_TOKEN_TYPE =
	'urn:ietf:params:oauth:token-type:access_token';

/** A token and its declared type, as the request carried them. Values are never echoed in a refusal. */
export interface TokenPair {
	readonly token: string;
	readonly type: string;
}

/**
 * The `<prefix>_token` and `<prefix>_token_type` of a request: `null` when
 * both are absent, and an `invalid_request` for one without the other, for a
 * repeated parameter, or for a type other than the access-token URN.
 */
export function readPair(
	params: OAuthParams,
	prefix: 'subject' | 'actor',
): TokenPair | null {
	const invalid = fail('invalid_request');
	const token = param(params, `${prefix}_token`, invalid);
	const type = param(params, `${prefix}_token_type`, invalid);
	if (token === undefined && type === undefined) return null;
	if (token === undefined) {
		throw invalid(`${prefix}_token_type is given without ${prefix}_token`);
	}
	if (type === undefined) {
		throw invalid(`${prefix}_token is given without ${prefix}_token_type`);
	}
	if (type !== ACCESS_TOKEN_TYPE) {
		throw invalid(`${prefix}_token_type must be ${ACCESS_TOKEN_TYPE}`);
	}
	return { token, type };
}

/**
 * A token bound to a DPoP key (`jkt`) is exchanged only with a proof of that
 * key: no proof is `invalid_grant`, another key `invalid_dpop_proof`, as for a
 * bound refresh token. An unbound token needs no proof.
 */
export function checkBoundHolder(
	held: string | undefined,
	proved: string | undefined,
	name: 'subject' | 'actor',
): void {
	if (held === undefined) return;
	if (proved === undefined) {
		throw fail('invalid_grant')(
			`the ${name} token is bound to a DPoP key: send a proof of that key`,
		);
	}
	if (proved !== held) {
		throw fail('invalid_dpop_proof')(
			`the proof is not from the key the ${name} token is bound to`,
		);
	}
}
