/** Whether a token request must carry a DPoP proof: the server's `dpop.required` or the client's `dpopBoundAccessTokens` (RFC 9449 §5.2). */

import type { OAuthClientRecord } from '../../store/types';
import { requiredFor } from '../client-requirement';
import { fail } from '../errors';
import type { ServerContext } from '../options';
import { type DPoPRequest, endpointProofJkt } from './endpoint-proof';

/**
 * The thumbprint of the key a token request proves, or `undefined` when it
 * carries no proof and none is required. A missing proof where one is required
 * is `invalid_dpop_proof`, before anything is consumed. A client that requires
 * DPoP on a server without the `dpop` option cannot be served: that is a
 * `TypeError` (the wiring is wrong, not the request).
 */
export async function requiredProofJkt(
	ctx: ServerContext,
	client: OAuthClientRecord | null,
	dpop: DPoPRequest | undefined,
): Promise<string | undefined> {
	const clientRequires = client?.dpopBoundAccessTokens === true;
	if (clientRequires && ctx.dpop === null) {
		throw new TypeError(
			`createOAuthServer: a client requires DPoP-bound access tokens (dpopBoundAccessTokens), but the server has no dpop option`,
		);
	}
	const jkt = await endpointProofJkt(ctx, dpop);
	if (
		jkt === undefined &&
		(clientRequires ||
			(ctx.dpop !== null && requiredFor(ctx.dpop.required, client)))
	) {
		throw fail('invalid_dpop_proof')(
			clientRequires
				? 'this client requires DPoP-bound access tokens: send a DPoP proof'
				: 'this server requires DPoP-bound access tokens: send a DPoP proof',
		);
	}
	return jkt;
}
