/** The token endpoint's `refresh_token` grant (RFC 6749 §6, RFC 9700 §4.14). */

import { hashOAuthSecret } from '../secrets';
import { OAuthError, type OAuthErrorCode } from './errors';
import type { OAuthTokenResponse } from './exchange';
import type { ServerContext } from './options';
import { type OAuthParams, param } from './params';
import { buildTokens, tokenResponse } from './tokens';

export async function exchangeRefreshToken(
	ctx: ServerContext,
	params: OAuthParams,
): Promise<OAuthTokenResponse> {
	const fail = (code: OAuthErrorCode) => (description: string) =>
		new OAuthError(code, description);
	const invalid = fail('invalid_request');
	const grantFailed = fail('invalid_grant');

	if (param(params, 'grant_type', invalid) !== 'refresh_token') {
		throw fail('unsupported_grant_type')('grant_type must be "refresh_token"');
	}
	const secret = param(params, 'refresh_token', invalid);
	const clientId = param(params, 'client_id', invalid);
	const resource = param(params, 'resource', fail('invalid_target'));
	const scope = param(params, 'scope', fail('invalid_scope'));
	if (secret === undefined) throw invalid('refresh_token is required');
	if (clientId === undefined) throw invalid('client_id is required');

	const now = ctx.clock.now();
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
	const grant = await ctx.store.findGrant(current.grantId);
	if (grant === null || grant.revokedAt !== null) {
		throw grantFailed('the grant was revoked');
	}
	// A later, narrower consent shrinks the grant: what it no longer allows is not renewed.
	const allowed = current.scopes.filter((s) => grant.scopes.includes(s));
	if (allowed.length === 0) {
		throw grantFailed('the grant no longer allows any scope of this token');
	}
	let accessScopes = allowed;
	if (scope !== undefined) {
		const asked = [...new Set(scope.split(' ').filter((s) => s !== ''))];
		if (asked.length === 0 || asked.some((s) => !allowed.includes(s))) {
			throw fail('invalid_scope')(
				'scope must be a subset of what the refresh token carries',
			);
		}
		accessScopes = asked.sort();
	}
	const user = await ctx.auth.findUser(current.userId);
	if (user === null || !user.active) {
		throw grantFailed('the user is gone or inactive');
	}

	const tokens = buildTokens(ctx, {
		grantId: current.grantId,
		userId: current.userId,
		clientId: current.clientId,
		resource: current.resource,
		scopes: allowed,
		accessScopes,
		now,
		absoluteExpiresAt: current.absoluteExpiresAt,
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
	return tokenResponse(ctx, tokens, accessScopes);
}
