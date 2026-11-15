/** Which tokens a proved DPoP key binds, and who may redeem what is bound (RFC 9449 §5, §8). */

import type { OAuthClientRecord } from '../../store/types';
import { isConfidential } from '../client-auth';
import { fail } from '../errors';

/** The `jkt` of each record a request mints: the access token's and the refresh token's. */
export interface DPoPBinding {
	readonly jkt?: string;
	readonly refreshJkt?: string;
}

/**
 * What a proof binds: the access token always, the refresh token only for a
 * public client (RFC 9449 §5: a confidential client's refresh token is already
 * held by its credentials). An unbound refresh token presented with a proof
 * stays unbound: a deliberate departure from §5's MUST.
 * `client` is `null` or a public record for a public client.
 */
export function bindingFor(
	client: OAuthClientRecord | null,
	jkt: string | undefined,
): DPoPBinding {
	if (jkt === undefined) return {};
	return client !== null && isConfidential(client)
		? { jkt }
		: { jkt, refreshJkt: jkt };
}

/** A code that carries a key (`dpop_jkt`) is redeemed only with a proof of that key. */
export function checkCodeKey(
	announced: string | undefined,
	proved: string | undefined,
): void {
	if (announced !== undefined && announced !== proved) {
		throw fail('invalid_dpop_proof')(
			'the proof is not from the key the authorization request announced',
		);
	}
}

/**
 * A bound refresh token is rotated only by the key that holds it: no proof is
 * `invalid_grant`, another key `invalid_dpop_proof`. An unbound one is not
 * checked, and stays unbound whatever proof comes with it: binding it on the
 * first proof would let whoever holds a pre-DPoP token choose the key.
 */
export function checkRefreshHolder(
	held: string | undefined,
	proved: string | undefined,
): void {
	if (held === undefined) return;
	if (proved === undefined) {
		throw fail('invalid_grant')('the refresh token is bound to a DPoP key');
	}
	if (proved !== held) {
		throw fail('invalid_dpop_proof')(
			'the proof is not from the key the refresh token is bound to',
		);
	}
}
