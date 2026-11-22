/**
 * The userinfo fallback of a connection: after the ID token is verified, the
 * claims it lacks are read from the issuer's userinfo endpoint.
 */

import * as oauth from 'oauth4webapi';
import { clientOf } from './code-exchange';
import { inStep, providerError } from './failure';
import type { transport } from './transport';

const STEP = 'the userinfo request';

/** What the request needs: the discovered server, its guarded transport and the client id. */
export interface UserinfoSetup {
	readonly server: oauth.AuthorizationServer;
	readonly http: ReturnType<typeof transport>;
	readonly clientId: string;
}

/**
 * The ID token's claims, with the ones in `names` that it lacks filled from
 * userinfo. Throws `PROVIDER_ERROR` when the issuer lists no
 * `userinfo_endpoint`, the access token is not a bearer one (DPoP is not
 * supported here), the answer is not a JSON object with the ID token's `sub`,
 * or the endpoint fails: never a silent skip, never a merge of an answer for
 * another subject. A claim the ID token carries is never replaced, and no
 * claim outside `names` is read.
 */
export async function fillFromUserinfo(
	setup: UserinfoSetup,
	tokens: oauth.TokenEndpointResponse,
	claims: oauth.IDToken,
	names: readonly string[],
): Promise<oauth.IDToken> {
	return inStep(STEP, async () => {
		const subject = claims.sub;
		if (
			setup.server.userinfo_endpoint === undefined ||
			tokens.token_type !== 'bearer' ||
			typeof subject !== 'string' ||
			subject === ''
		) {
			throw providerError(STEP, 'refused');
		}
		const client = clientOf(setup.clientId);
		const response = await oauth.userInfoRequest(
			setup.server,
			client,
			tokens.access_token,
			setup.http,
		);
		const info = await oauth.processUserInfoResponse(
			setup.server,
			client,
			subject,
			response,
		);
		const filled: Record<string, unknown> = {};
		for (const name of names) {
			if (claims[name] === undefined && info[name] !== undefined) {
				filled[name] = info[name];
			}
		}
		return { ...claims, ...filled } as oauth.IDToken;
	});
}
