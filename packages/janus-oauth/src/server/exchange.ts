/** The token endpoint's `authorization_code` grant (RFC 6749 §4.1.3, RFC 7636, RFC 8707). */

import { hashOAuthSecret } from '../secrets';
import { authenticateClient, type OAuthClientCredentials } from './client-auth';
import { OAuthError, type OAuthErrorCode } from './errors';
import type { ServerContext } from './options';
import { type OAuthParams, param } from './params';
import { verifyPkce } from './pkce';
import { exchangeRefreshToken } from './refresh';
import { standingScopes } from './standing';
import { tokenResponse } from './token-response';
import { mintForCode, signingKeyFor } from './tokens';

/** The token endpoint's answer (RFC 6749 §5.1). */
export interface OAuthTokenResponse {
	/** Fields the `tokenResponse` hook added (`id_token`, …); never one of the five below. */
	readonly [extra: string]: unknown;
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
	credentials: OAuthClientCredentials | null = null,
): Promise<OAuthTokenResponse> {
	const fail = (code: OAuthErrorCode) => (description: string) =>
		new OAuthError(code, description);
	const invalid = fail('invalid_request');
	const grantFailed = fail('invalid_grant');

	if (param(params, 'grant_type', invalid) !== 'authorization_code') {
		throw fail('unsupported_grant_type')(
			'grant_type must be authorization_code',
		);
	}
	const code = param(params, 'code', invalid);
	const redirectUri = param(params, 'redirect_uri', invalid);
	const verifier = param(params, 'code_verifier', invalid);
	const resource =
		param(params, 'resource', fail('invalid_target')) ?? ctx.defaultResource;
	if (code === undefined) throw invalid('code is required');
	if (redirectUri === undefined) throw invalid('redirect_uri is required');
	if (verifier === undefined) throw invalid('code_verifier is required');
	if (resource === null) {
		throw fail('invalid_target')('resource is required (RFC 8707)');
	}

	// Before the code is consumed: a wrong secret must not burn it.
	const client = await authenticateClient(ctx, params, credentials);
	const clientId = client?.id ?? param(params, 'client_id', invalid);
	const now = ctx.clock.now();
	// Before the code is consumed: a missing key must not burn it.
	const signingKey = await signingKeyFor(ctx, now);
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
	const scopes = await standingScopes(ctx, stored, 'code');

	const tokens = await mintForCode(ctx, stored, scopes, signingKey, now);
	const answer = await tokenResponse(ctx, tokens, scopes, {
		...stored,
		grantType: 'authorization_code',
		now,
	});
	await ctx.store.insertAccessToken(tokens.pair.accessToken);
	await ctx.store.insertRefreshToken(tokens.pair.refreshToken);
	// A revoke may have run between the grant check and the inserts, missing the pair just stored.
	const after = await ctx.store.findGrant(stored.grantId);
	if (after === null || after.revokedAt !== null) {
		await ctx.store.revokeGrant(stored.grantId, now);
		throw grantFailed('the grant was revoked');
	}
	return answer;
}

/** The token endpoint: the grant type picks `exchangeCode` or `exchangeRefreshToken`. */
export async function exchange(
	ctx: ServerContext,
	params: OAuthParams,
	credentials: OAuthClientCredentials | null = null,
): Promise<OAuthTokenResponse> {
	const type = param(
		params,
		'grant_type',
		(d) => new OAuthError('invalid_request', d),
	);
	if (type === 'authorization_code')
		return exchangeCode(ctx, params, credentials);
	if (type === 'refresh_token') {
		return exchangeRefreshToken(ctx, params, credentials);
	}
	throw type === undefined
		? new OAuthError('invalid_request', 'grant_type is required')
		: new OAuthError(
				'unsupported_grant_type',
				'grant_type must be authorization_code or refresh_token',
			);
}
