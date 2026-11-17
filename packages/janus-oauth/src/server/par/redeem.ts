/** Redeeming a pushed request at `/authorize` (RFC 9126 §4): only `client_id` and `request_uri` count. */

import { redirectUriMatches } from '../../registration/redirect-uri';
import { mintOAuthSecret } from '../../secrets';
import type {
	OAuthAuthorizationRequestRecord,
	OAuthClientRecord,
} from '../../store/types';
import { assertRequestDetailsStored } from '../authorization-details/stored';
import { resolveClient } from '../clients';
import { fail, OAuthError } from '../errors';
import type { ServerContext } from '../options';
import { type OAuthParams, param } from '../params';
import { pushedIdOf } from './request-uri';

const invalid = (description: string) =>
	new OAuthError('invalid_request_uri', description);

const UNUSABLE = 'request_uri is unknown, already used, or lapsed';

/**
 * Takes the pushed request `request_uri` names, once, and keeps a normal
 * pending request with its values. Every failure is `invalid_request_uri`,
 * shown and never redirected: nothing the caller sent is trusted yet.
 */
export async function redeemPushedRequest(
	ctx: ServerContext,
	params: OAuthParams,
	requestUri: string,
): Promise<{
	readonly record: OAuthAuthorizationRequestRecord;
	readonly client: OAuthClientRecord;
}> {
	if (ctx.par === null) {
		throw invalid('pushed authorization requests are not enabled');
	}
	const clientId = param(params, 'client_id', fail('invalid_request'));
	if (clientId === undefined) {
		throw new OAuthError(
			'invalid_request',
			'client_id is required with request_uri',
		);
	}
	const id = pushedIdOf(requestUri);
	if (id === null) throw invalid(UNUSABLE);

	const now = ctx.clock.now();
	const pushed = await ctx.store.findAuthorizationRequest(id);
	if (pushed === null || pushed.clientId !== clientId) throw invalid(UNUSABLE);
	// Checked before the request is consumed: a client that changed since the push does not burn it.
	const client = await resolveClient(ctx, pushed.clientId);
	if (
		client === null ||
		!redirectUriMatches(pushed.redirectUri, client.redirectUris)
	) {
		throw invalid(UNUSABLE);
	}
	// One use: of concurrent redemptions, one gets the record.
	const taken = await ctx.store.consumeAuthorizationRequest(id, now);
	if (taken === null || taken.clientId !== clientId) throw invalid(UNUSABLE);

	const record: OAuthAuthorizationRequestRecord = {
		...taken,
		id: mintOAuthSecret(),
		createdAt: now,
		expiresAt: new Date(now.getTime() + ctx.requestMs),
	};
	await ctx.store.insertAuthorizationRequest(record);
	await assertRequestDetailsStored(
		ctx,
		record.id,
		record.authorizationDetails ?? [],
	);
	return { record, client };
}
