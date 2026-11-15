/** The token endpoint's `refresh_token` grant (RFC 6749 §6, RFC 9700 §4.14). */

import { hashOAuthSecret } from '../secrets';
import { authenticateClient, type OAuthClientCredentials } from './client-auth';
import { assertClientGrant } from './client-grants';
import { type DPoPRequest, tokenProofJkt } from './dpop/at-token';
import { assertBoundStored } from './dpop/bound-store';
import { fail, OAuthError } from './errors';
import type { OAuthTokenResponse } from './exchange';
import type { ServerContext } from './options';
import { type OAuthParams, param } from './params';
import { standingScopes } from './standing';
import { tokenResponse } from './token-response';
import { buildTokens, openIdOf } from './tokens';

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
	const jkt = await tokenProofJkt(ctx, dpop);
	const now = ctx.clock.now();
	const grantFailed = fail('invalid_grant');
	const currentHash = hashOAuthSecret(secret);
	const current = await ctx.store.findRefreshToken(currentHash);
	if (current === null) {
		throw grantFailed('the refresh token is unknown, lapsed or revoked');
	}
	// A mismatch spends nothing: only the holder of the right client may rotate.
	if (current.clientId !== clientId) {
		throw grantFailed('the refresh token was issued to another client');
	}
	if (resource !== undefined && current.resource !== resource) {
		throw fail('invalid_target')(
			'resource differs from the one the token was issued for',
		);
	}
	// A bound refresh token (a public client's) is rotated only by the key that holds it.
	if (current.jkt !== undefined) {
		if (jkt === undefined) {
			throw grantFailed('the refresh token is bound to a DPoP key');
		}
		if (jkt !== current.jkt) {
			throw fail('invalid_dpop_proof')(
				'the proof is not from the key the refresh token is bound to',
			);
		}
	}
	const allowed = await standingScopes(ctx, current, 'token');
	const accessScopes = narrowedScopes(scope, allowed);

	const tokens = await buildTokens(ctx, {
		grantId: current.grantId,
		userId: current.userId,
		clientId: current.clientId,
		resource: current.resource,
		scopes: allowed,
		accessScopes,
		...openIdOf(current),
		now,
		absoluteExpiresAt: current.absoluteExpiresAt,
		...(jkt === undefined ? {} : { jkt }),
		// The successor keeps the predecessor's key: a store keeps what it is given.
		...(current.jkt === undefined ? {} : { refreshJkt: current.jkt }),
	});
	const answer = await tokenResponse(ctx, tokens, accessScopes, {
		...current,
		grantType: 'refresh_token',
		now,
	});
	const rotation = await ctx.store.rotateRefreshToken(
		currentHash,
		tokens.pair,
		now,
	);
	if (rotation.status === 'reused') {
		// RFC 9700 §4.14: a spent refresh token shown again may be stolen, so the whole grant goes.
		await ctx.store.revokeGrant(rotation.previous.grantId, now);
		throw grantFailed(
			'the refresh token was already used; the grant is revoked',
		);
	}
	if (rotation.status === 'absent') {
		throw grantFailed('the refresh token is unknown, lapsed or revoked');
	}
	// A revoke may have run between the grant check and the rotation, missing the pair just stored.
	const after = await ctx.store.findGrant(current.grantId);
	if (after === null || after.revokedAt !== null) {
		await ctx.store.revokeGrant(current.grantId, now);
		throw grantFailed('the grant was revoked');
	}
	await assertBoundStored(ctx, tokens.pair);
	return answer;
}
