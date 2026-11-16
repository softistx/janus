/** The pushed authorization request endpoint (RFC 9126 §2.1): a client sends its request to the server, not through the browser. */

import { hashOAuthSecret, mintOAuthSecret } from '../../secrets';
import { checkAuthorizationParams } from '../authorize-params';
import {
	authenticateClient,
	isConfidential,
	type OAuthClientCredentials,
} from '../client-auth';
import { resolveClient } from '../clients';
import { pushedDpopJkt } from '../dpop/dpop-jkt';
import type { DPoPRequest } from '../dpop/endpoint-proof';
import { fail, OAuthError } from '../errors';
import type { ServerContext } from '../options';
import { type OAuthParams, param } from '../params';
import { PAR_ID_PREFIX, REQUEST_URI_PREFIX } from './request-uri';

/** The answer of `/par` (RFC 9126 §2.2), as the endpoint will serialise it. */
export interface OAuthPushedAuthorization {
	/** What the client puts in `/authorize?request_uri=`: `urn:ietf:params:oauth:request_uri:<secret>`. */
	readonly requestUri: string;
	/** Seconds the `request_uri` lives. */
	readonly expiresIn: number;
}

/** Every refusal of `/par` is plain: answered to the client, never redirected. */
const plain = () => fail;

export async function pushAuthorizationRequest(
	ctx: ServerContext,
	params: OAuthParams,
	credentials: OAuthClientCredentials | null = null,
	dpop?: DPoPRequest,
): Promise<OAuthPushedAuthorization> {
	const par = ctx.par;
	if (par === null) {
		throw new OAuthError(
			'invalid_request',
			'pushed authorization requests are not enabled on this server',
		);
	}
	// A public client is known by its `client_id` alone, so a metadata document
	// client is resolved as `/authorize` resolves it (and a stale copy refetched).
	let client = await authenticateClient(ctx, params, credentials);
	if (
		credentials === null &&
		(client === null || client.source === 'metadata')
	) {
		const bodyId = param(params, 'client_id', fail('invalid_request'));
		if (bodyId !== undefined) client = await resolveClient(ctx, bodyId);
		// Only a public client may be known by its id alone.
		if (client !== null && isConfidential(client)) {
			throw new OAuthError('invalid_client', 'client authentication failed');
		}
	}
	if (client === null) {
		throw new OAuthError('invalid_client', 'client authentication failed');
	}
	if (param(params, 'request_uri', fail('invalid_request')) !== undefined) {
		throw new OAuthError(
			'invalid_request',
			'request_uri must not be sent to the pushed authorization request endpoint',
		);
	}
	const checked = checkAuthorizationParams(ctx, client, params, plain);

	// After the client and the parameters, before anything is stored.
	const dpopJkt = await pushedDpopJkt(ctx, checked.dpopJkt, dpop);

	const secret = mintOAuthSecret();
	const now = ctx.clock.now();
	await ctx.store.insertAuthorizationRequest({
		id: PAR_ID_PREFIX + hashOAuthSecret(secret),
		clientId: client.id,
		redirectUri: checked.redirectUri,
		resource: checked.resource,
		scopes: checked.scopes,
		state: checked.state,
		...(checked.nonce === undefined ? {} : { nonce: checked.nonce }),
		codeChallenge: checked.challenge,
		codeChallengeMethod: 'S256',
		...(dpopJkt === undefined ? {} : { dpopJkt }),
		createdAt: now,
		expiresAt: new Date(now.getTime() + par.pushedRequestMs),
	});
	return {
		requestUri: REQUEST_URI_PREFIX + secret,
		expiresIn: Math.floor(par.pushedRequestMs / 1000),
	};
}
