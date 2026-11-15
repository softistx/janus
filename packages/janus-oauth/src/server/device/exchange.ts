/** The token endpoint's `device_code` grant (RFC 8628 §3.4 and §3.5). */

import { hashOAuthSecret } from '../../secrets';
import type { OAuthClientCredentials } from '../client-auth';
import { OAuthError, type OAuthErrorCode } from '../errors';
import type { OAuthTokenResponse } from '../exchange';
import type { ServerContext } from '../options';
import { type OAuthParams, param } from '../params';
import { standingScopes } from '../standing';
import { tokenResponse } from '../token-response';
import { mintForCode, openIdOf, signingKeyFor, storeTokens } from '../tokens';
import { deviceClient } from './authorize';
import { DEVICE_GRANT } from './grant';
import { deviceOf } from './options';

const fail = (code: OAuthErrorCode) => (description: string) =>
	new OAuthError(code, description);

export async function exchangeDeviceCode(
	ctx: ServerContext,
	params: OAuthParams,
	credentials: OAuthClientCredentials | null = null,
): Promise<OAuthTokenResponse> {
	deviceOf(ctx.device);
	const invalid = fail('invalid_request');
	const grantFailed = fail('invalid_grant');
	if (param(params, 'grant_type', invalid) !== DEVICE_GRANT) {
		throw fail('unsupported_grant_type')(`grant_type must be ${DEVICE_GRANT}`);
	}
	const deviceCode = param(params, 'device_code', invalid);
	if (deviceCode === undefined) throw invalid('device_code is required');
	const resource = param(params, 'resource', fail('invalid_target'));

	// Before the poll: a wrong secret or a missing key must not spend the code.
	const client = await deviceClient(ctx, params, credentials);
	const now = ctx.clock.now();
	const signingKey = await signingKeyFor(ctx, now);
	const poll = await ctx.store.pollDeviceAuthorization?.(
		hashOAuthSecret(deviceCode),
		now,
	);
	if (poll === undefined) throw grantFailed('the device code is unknown');
	switch (poll.status) {
		case 'pending':
			throw fail('authorization_pending')('the user has not decided yet');
		case 'slow_down':
			throw fail('slow_down')(
				`polled too fast: wait ${Math.ceil(poll.intervalMs / 1000)} seconds between polls`,
			);
		case 'expired':
			throw fail('expired_token')('the device code has lapsed');
		case 'denied':
			throw fail('access_denied')('the user denied the request');
		case 'absent':
			throw grantFailed('the device code is unknown');
		case 'replayed':
			// Like a replayed code (RFC 9700 §4.3): it may have leaked, so what it opened is revoked.
			if (poll.authorization.grantId !== undefined) {
				await ctx.store.revokeGrant(poll.authorization.grantId, now);
			}
			throw grantFailed('the device code was already used');
	}
	const stored = poll.authorization;
	const { grantId, userId } = stored;
	if (grantId === undefined || userId === undefined) {
		throw grantFailed('the device authorization carries no approval');
	}
	if (stored.clientId !== client.id) {
		throw grantFailed('the device code was issued to another client');
	}
	if (resource !== undefined && resource !== stored.resource) {
		throw grantFailed('resource differs from the device authorization');
	}
	const scopes = await standingScopes(
		ctx,
		{ grantId, userId, scopes: stored.scopes },
		'code',
	);
	const tokens = await mintForCode(
		ctx,
		{
			...openIdOf(stored),
			grantId,
			userId,
			clientId: stored.clientId,
			resource: stored.resource,
		},
		scopes,
		signingKey,
		now,
	);
	const answer = await tokenResponse(ctx, tokens, scopes, {
		...openIdOf(stored),
		grantType: DEVICE_GRANT,
		grantId,
		userId,
		clientId: stored.clientId,
		resource: stored.resource,
		now,
	});
	await storeTokens(ctx, tokens, grantId, now);
	return answer;
}
