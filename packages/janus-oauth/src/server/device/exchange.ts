/** The token endpoint's `device_code` grant (RFC 8628 §3.4 and §3.5). */

import { hashOAuthSecret } from '../../secrets';
import type {
	OAuthDeviceAuthorizationRecord,
	OAuthDevicePoll,
} from '../../store/types';
import { DEVICE_GRANT } from '../../store/types';
import type { OAuthClientCredentials } from '../client-auth';
import { issuesRefreshToken } from '../client-grants';
import { bindingFor } from '../dpop/binding';
import type { DPoPRequest } from '../dpop/endpoint-proof';
import { requiredProofJkt } from '../dpop/required';
import { fail } from '../errors';
import type { OAuthTokenResponse } from '../exchange';
import type { ServerContext } from '../options';
import { type OAuthParams, param } from '../params';
import { standingAccess } from '../standing';
import { openIdOf } from '../token-builders';
import { tokenResponse } from '../token-response';
import { mintForGrant, signingKeyFor, storeTokens } from '../tokens';
import { deviceClient } from './authorize';
import { requireDevice } from './options';

/** What a poll that did not hand the approval over means to the client: always a thrown error. */
async function pollOutcome(
	ctx: ServerContext,
	poll: Exclude<OAuthDevicePoll, { status: 'approved' }>,
	now: Date,
): Promise<never> {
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
			throw fail('invalid_grant')('the device code is unknown');
		case 'replayed':
			// Like a replayed code (RFC 9700 §4.3): it may have leaked, so what it opened is revoked.
			if (poll.authorization.grantId !== undefined) {
				await ctx.store.revokeGrant(poll.authorization.grantId, now);
			}
			throw fail('invalid_grant')('the device code was already used');
	}
}

/** What an approved record may still open: its standing scopes and details, and the facts the tokens carry. */
async function openApproval(
	ctx: ServerContext,
	stored: OAuthDeviceAuthorizationRecord,
) {
	const { grantId, userId } = stored;
	if (grantId === undefined || userId === undefined) {
		throw fail('invalid_grant')('the device authorization carries no approval');
	}
	const standing = await standingAccess(
		ctx,
		{
			grantId,
			userId,
			scopes: stored.scopes,
			...(stored.authorizationDetails === undefined
				? {}
				: { authorizationDetails: stored.authorizationDetails }),
		},
		'device authorization',
	);
	const source = {
		...openIdOf(stored),
		grantId,
		userId,
		clientId: stored.clientId,
		resource: stored.resource,
	};
	return { source, standing };
}

export async function exchangeDeviceCode(
	ctx: ServerContext,
	params: OAuthParams,
	credentials: OAuthClientCredentials | null = null,
	dpop?: DPoPRequest,
): Promise<OAuthTokenResponse> {
	requireDevice(ctx.device);
	const invalid = fail('invalid_request');
	if (param(params, 'grant_type', invalid) !== DEVICE_GRANT) {
		throw fail('unsupported_grant_type')(`grant_type must be ${DEVICE_GRANT}`);
	}
	const deviceCode = param(params, 'device_code', invalid);
	if (deviceCode === undefined) throw invalid('device_code is required');
	const resource = param(params, 'resource', fail('invalid_target')) ?? null;

	// Before the poll: a wrong secret or a missing key must not spend the code.
	const client = await deviceClient(ctx, params, credentials);
	// Before the poll: a bad proof must not spend the code.
	const jkt = await requiredProofJkt(ctx, client, dpop);
	const now = ctx.clock.now();
	const signingKey = await signingKeyFor(ctx, now);
	// The store checks the client and the resource inside the poll: a stranger's poll consumes nothing.
	const poll = await ctx.store.pollDeviceAuthorization?.(
		hashOAuthSecret(deviceCode),
		now,
		{ clientId: client.id, resource },
	);
	if (poll === undefined)
		throw fail('invalid_grant')('the device code is unknown');
	if (poll.status !== 'approved') return pollOutcome(ctx, poll, now);

	const stored = poll.authorization;
	// The store checks it in the poll; a lapsed approval never mints, whatever the store answered.
	if (stored.expiresAt.getTime() <= now.getTime()) {
		throw fail('expired_token')('the device code has lapsed');
	}
	const { source, standing } = await openApproval(ctx, stored);
	const { scopes } = standing;
	const { grantId } = source;
	const tokens = await mintForGrant(
		ctx,
		source,
		scopes,
		signingKey,
		now,
		bindingFor(client, jkt),
		{
			refresh: issuesRefreshToken(client),
			// A sign-in: it opens the chain its rotations and exchanges stay in.
			chain: 'new',
			authorizationDetails: standing.authorizationDetails,
		},
	);
	const answer = await tokenResponse(ctx, tokens, {
		...source,
		grantType: DEVICE_GRANT,
		now,
	});
	await storeTokens(ctx, tokens, grantId, now);
	return answer;
}
