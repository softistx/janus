/** The token endpoint's `refresh_token` grant (RFC 6749 §6, RFC 9700 §4.14). */

import { hashOAuthSecret } from '../secrets';
import type { OAuthRefreshTokenRecord } from '../store/types';
import {
	askedAuthorizationDetails,
	narrowedAuthorizationDetails,
} from './authorization-details/narrow';
import { assertTokenDetailsStored } from './authorization-details/stored';
import { authenticateClient, type OAuthClientCredentials } from './client-auth';
import { assertClientGrant } from './client-grants';
import { checkRefreshHolder } from './dpop/binding';
import { assertBoundStored } from './dpop/bound-store';
import type { DPoPRequest } from './dpop/endpoint-proof';
import { requiredProofJkt } from './dpop/required';
import { fail, OAuthError } from './errors';
import type { OAuthTokenResponse } from './exchange';
import type { ServerContext } from './options';
import { type OAuthParams, param } from './params';
import { namesHeldResource } from './refresh-resource';
import {
	issueTolerated,
	refuseIfSessionEnded,
	revokeReused,
	withinReuseGrace,
} from './refresh-reuse';
import { assertChainStands } from './revoke-chain';
import { assertSessionStands } from './revoke-session';
import { standingAccess } from './standing';
import { openIdOf } from './token-builders';
import { tokenResponse } from './token-response';
import { buildTokens, type MintedPair } from './tokens';
import { usableGrant } from './usable-grant';

/** The grant type, the refresh token and the optional `resource` and `scope` of the request. */
function refreshParams(params: OAuthParams): {
	secret: string;
	resource: string | undefined;
	scope: string | undefined;
} {
	const invalid = fail('invalid_request');
	if (param(params, 'grant_type', invalid) !== 'refresh_token') {
		throw fail('unsupported_grant_type')('grant_type must be refresh_token');
	}
	const secret = param(params, 'refresh_token', invalid);
	const resource = param(params, 'resource', fail('invalid_target'));
	const scope = param(params, 'scope', fail('invalid_scope'));
	if (secret === undefined) throw invalid('refresh_token is required');
	return { secret, resource, scope };
}

/** The scopes of the new access token: `scope` (a subset of `allowed`), else all of `allowed`. */
function narrowedScopes(
	scope: string | undefined,
	allowed: readonly string[],
): readonly string[] {
	if (scope === undefined) return allowed;
	const asked = [...new Set(scope.split(' ').filter((s) => s !== ''))];
	if (asked.length === 0 || asked.some((s) => !allowed.includes(s))) {
		throw fail('invalid_scope')(
			'scope must be a subset of what the refresh token carries',
		);
	}
	return asked.sort();
}

/** The refresh token the request holds, once it is known, the client's own, for the resource asked and held by the right key. */
async function heldRefreshToken(
	ctx: ServerContext,
	currentHash: string,
	expected: {
		readonly clientId: string | undefined;
		readonly resource: string | undefined;
		readonly jkt: string | undefined;
	},
): Promise<OAuthRefreshTokenRecord> {
	const grantFailed = fail('invalid_grant');
	const current = await ctx.store.findRefreshToken(currentHash);
	if (current === null) {
		throw grantFailed('the refresh token is unknown, lapsed or revoked');
	}
	// A mismatch spends nothing: only the holder of the right client may rotate.
	if (current.clientId !== expected.clientId) {
		throw grantFailed('the refresh token was issued to another client');
	}
	if (
		expected.resource !== undefined &&
		!namesHeldResource(expected.resource, current.resource, ctx.resources)
	) {
		throw fail('invalid_target')(
			'resource differs from the one the token was issued for',
		);
	}
	// An unbound token stays unbound here, see checkRefreshHolder.
	checkRefreshHolder(current.jkt, expected.jkt);
	return current;
}

/** Swaps the spent refresh token for its successor, then reads back what the store kept. */
async function rotateRefreshToken(
	ctx: ServerContext,
	input: {
		readonly currentHash: string;
		readonly grantId: string;
		readonly tokens: MintedPair;
		readonly now: Date;
	},
): Promise<void> {
	const { currentHash, grantId, tokens, now } = input;
	const grantFailed = fail('invalid_grant');
	const rotation = await ctx.store.rotateRefreshToken(
		currentHash,
		tokens.pair,
		now,
	);
	// Spent by a concurrent request since it was read above.
	if (rotation.status === 'reused') {
		const { previous } = rotation;
		// Read again: that rotation may be later than `now`.
		return withinReuseGrace(ctx, previous, ctx.clock.now())
			? issueTolerated(ctx, previous, tokens, now)
			: revokeReused(ctx, previous, now);
	}
	if (rotation.status === 'absent') {
		throw grantFailed('the refresh token is unknown, lapsed or revoked');
	}
	// After the write: a session ended meanwhile takes the successor pair.
	await assertSessionStands(ctx, tokens.pair.accessToken.sid, now);
	// A revoke may have run between the grant check and the rotation, missing the
	// pair just stored: of the grant, or of this chain. Both are read at once.
	const [grant] = await Promise.all([
		ctx.store.findGrant(grantId),
		assertChainStands(ctx, currentHash, now),
	]);
	const after = usableGrant(grant, 'findGrant');
	if (after === null || after.revokedAt !== null) {
		await ctx.store.revokeGrant(grantId, now);
		throw grantFailed('the grant was revoked');
	}
	await assertBoundStored(ctx, tokens.pair);
	await assertTokenDetailsStored(ctx, tokens.pair);
}

export async function exchangeRefreshToken(
	ctx: ServerContext,
	params: OAuthParams,
	credentials: OAuthClientCredentials | null = null,
	dpop?: DPoPRequest,
): Promise<OAuthTokenResponse> {
	const { secret, resource, scope } = refreshParams(params);
	const client = await authenticateClient(ctx, params, credentials);
	// Before the token is looked up: a client not registered for the grant rotates nothing.
	if (client !== null) assertClientGrant(client, 'refresh_token', fail);
	const clientId =
		client?.id ??
		param(params, 'client_id', (d) => new OAuthError('invalid_request', d));
	// Before the token is looked up: a bad proof rotates nothing.
	const jkt = await requiredProofJkt(ctx, client, dpop);
	const now = ctx.clock.now();
	const currentHash = hashOAuthSecret(secret);
	const current = await heldRefreshToken(ctx, currentHash, {
		clientId,
		resource,
		jkt,
	});
	const tolerated = withinReuseGrace(ctx, current, now);
	// Before any read of the grant: ending access waits on nothing it holds.
	if (current.rotatedAt !== null && !tolerated) {
		if (current.revokedAt === null) return revokeReused(ctx, current, now);
		// Revoked already, so there is nothing to end: only an ended session's is told.
		await refuseIfSessionEnded(ctx, current, now);
	}
	// Read-only so far: a malformed or undeclared detail spends nothing.
	const asked = await askedAuthorizationDetails(ctx, params, {
		client,
		resourceUrl: current.resource,
	});
	const standing = await standingAccess(ctx, current, 'token');
	const accessDetails = narrowedAuthorizationDetails(
		asked,
		standing.authorizationDetails,
		'refresh token',
	);
	const allowed = standing.scopes;
	const accessScopes = narrowedScopes(scope, allowed);

	const tokens = await buildTokens(ctx, {
		grantId: current.grantId,
		userId: current.userId,
		clientId: current.clientId,
		resource: current.resource,
		chainId: current.chainId,
		scopes: allowed,
		accessScopes,
		// The successor keeps the whole standing set; only the access token narrows.
		authorizationDetails: standing.authorizationDetails,
		accessAuthorizationDetails: accessDetails,
		...openIdOf(current),
		now,
		absoluteExpiresAt: current.absoluteExpiresAt,
		...(jkt === undefined ? {} : { jkt }),
		// The successor keeps the predecessor's key: a store keeps what it is given.
		...(current.jkt === undefined ? {} : { refreshJkt: current.jkt }),
	});
	const answer = await tokenResponse(ctx, tokens, {
		...current,
		grantType: 'refresh_token',
		now,
	});
	// A tolerated token is spent already: nothing to rotate.
	if (tolerated) await issueTolerated(ctx, current, tokens, now);
	else {
		await rotateRefreshToken(ctx, {
			currentHash,
			grantId: current.grantId,
			tokens,
			now,
		});
	}
	return answer;
}
