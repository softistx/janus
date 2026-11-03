/** The token endpoint's `authorization_code` grant (RFC 6749 §4.1.3, RFC 7636, RFC 8707). */

import { hashOAuthSecret } from '../secrets';
import { OAuthError, type OAuthErrorCode } from './errors';
import type { ServerContext } from './options';
import { type OAuthParams, param } from './params';
import { verifyPkce } from './pkce';
import { buildTokens, tokenResponse } from './tokens';

/** The token endpoint's answer (RFC 6749 §5.1). */
export interface OAuthTokenResponse {
	readonly access_token: string;
	readonly token_type: 'Bearer';
	/** Rotated at each use: the previous one is then spent (a reuse revokes the grant). */
	readonly refresh_token: string;
	/** Seconds. */
	readonly expires_in: number;
	/** Space-separated; may be narrower than what the client asked. */
	readonly scope: string;
}

export async function exchangeCode(
	ctx: ServerContext,
	params: OAuthParams,
): Promise<OAuthTokenResponse> {
	const fail = (code: OAuthErrorCode) => (description: string) =>
		new OAuthError(code, description);
	const invalid = fail('invalid_request');
	const grantFailed = fail('invalid_grant');

	if (param(params, 'grant_type', invalid) !== 'authorization_code') {
		throw fail('unsupported_grant_type')(
			'grant_type must be "authorization_code"',
		);
	}
	const code = param(params, 'code', invalid);
	const redirectUri = param(params, 'redirect_uri', invalid);
	const verifier = param(params, 'code_verifier', invalid);
	const clientId = param(params, 'client_id', invalid);
	const resource = param(params, 'resource', fail('invalid_target'));
	if (code === undefined) throw invalid('code is required');
	if (redirectUri === undefined) throw invalid('redirect_uri is required');
	if (verifier === undefined) throw invalid('code_verifier is required');
	if (clientId === undefined) throw invalid('client_id is required');
	if (resource === undefined) {
		throw fail('invalid_target')('resource is required (RFC 8707)');
	}

	const now = ctx.clock.now();
	const consumption = await ctx.store.consumeOAuthCode(
		hashOAuthSecret(code),
		now,
	);
	if (consumption.status === 'absent') {
		throw grantFailed('the code is unknown or has lapsed');
	}
	const stored = consumption.code;
	if (consumption.status === 'replayed') {
		// RFC 9700 §4.3: a replayed code means it may have leaked, so what it opened is revoked.
		await ctx.store.revokeGrant(stored.grantId, now);
		throw grantFailed('the code was already used');
	}
	// Each mismatch spends the code too: a guessed verifier gets one try.
	if (stored.clientId !== clientId) {
		throw grantFailed('the code was issued to another client');
	}
	if (stored.redirectUri !== redirectUri) {
		throw grantFailed('redirect_uri differs from the authorization request');
	}
	if (stored.resource !== resource) {
		throw grantFailed('resource differs from the authorization request');
	}
	if (!verifyPkce(verifier, stored.codeChallenge)) {
		throw grantFailed('code_verifier does not match the code_challenge');
	}
	const grant = await ctx.store.findGrant(stored.grantId);
	if (grant === null || grant.revokedAt !== null) {
		throw grantFailed('the grant was revoked');
	}
	const user = await ctx.auth.findUser(stored.userId);
	if (user === null || !user.active) {
		throw grantFailed('the user is gone or inactive');
	}
	// A later, narrower consent shrinks the grant: the code opens no more than it allows.
	const scopes = stored.scopes.filter((s) => grant.scopes.includes(s));
	if (scopes.length === 0) {
		throw grantFailed('the grant no longer allows any scope of this code');
	}

	const tokens = buildTokens(ctx, {
		grantId: stored.grantId,
		userId: stored.userId,
		clientId: stored.clientId,
		resource: stored.resource,
		scopes,
		now,
		absoluteExpiresAt: new Date(now.getTime() + ctx.refreshMaxMs),
	});
	await ctx.store.insertAccessToken(tokens.pair.accessToken);
	await ctx.store.insertRefreshToken(tokens.pair.refreshToken);
	// A revoke may have run between the grant check and the inserts, missing the pair just stored.
	const after = await ctx.store.findGrant(stored.grantId);
	if (after === null || after.revokedAt !== null) {
		await ctx.store.revokeGrant(stored.grantId, now);
		throw grantFailed('the grant was revoked');
	}
	return tokenResponse(ctx, tokens, scopes);
}
