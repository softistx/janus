/** The token endpoint's `authorization_code` grant (RFC 6749 §4.1.3, RFC 7636, RFC 8707). */

import { hashOAuthSecret } from '../secrets';
import {
	CLIENT_CREDENTIALS_GRANT,
	DEVICE_GRANT,
	type OAuthCodeRecord,
	TOKEN_EXCHANGE_GRANT,
} from '../store/types';
import {
	askedAuthorizationDetails,
	narrowedAuthorizationDetails,
} from './authorization-details/narrow';
import type { OAuthAuthorizationDetail } from './authorization-details/types';
import { authenticateClient, type OAuthClientCredentials } from './client-auth';
import { exchangeClientCredentials } from './client-credentials';
import { assertClientGrant, issuesRefreshToken } from './client-grants';
import { exchangeDeviceCode } from './device/exchange';
import { bindingFor, checkCodeKey } from './dpop/binding';
import type { DPoPRequest } from './dpop/endpoint-proof';
import { requiredProofJkt } from './dpop/required';
import { fail, OAuthError } from './errors';
import type { ServerContext } from './options';
import { type OAuthParams, param } from './params';
import { verifyPkce } from './pkce';
import { exchangeRefreshToken } from './refresh';
import { standingAccess } from './standing';
import { exchangeToken } from './token-exchange/exchange';
import { tokenResponse } from './token-response';
import { mintForGrant, signingKeyFor, storeTokens } from './tokens';

/** The token endpoint's answer (RFC 6749 §5.1). */
export interface OAuthTokenResponse {
	/** Fields the `tokenResponse` hook added (`id_token`, …); never one of the five below. */
	readonly [extra: string]: unknown;
	readonly access_token: string;
	/** `'DPoP'` when the request proved a DPoP key: the access token is then bound to it (RFC 9449 §7.1). */
	readonly token_type: 'Bearer' | 'DPoP';
	/** Rotated at each use: the previous one is then spent (a reuse revokes the grant). Omitted, never `null`, when none was minted. */
	readonly refresh_token?: string;
	/** Seconds. */
	readonly expires_in: number;
	/** Space-separated; may be narrower than what the client asked. */
	readonly scope: string;
	/**
	 * The authorization details (RFC 9396 §7) the access token holds: only when
	 * it holds any, never `[]` or `null`. May be a subset of what was asked
	 * at consent.
	 */
	readonly authorization_details?: readonly OAuthAuthorizationDetail[];
	/** Only on a token exchange answer (RFC 8693 §2.2.1): always the access-token URN. */
	readonly issued_token_type?: string;
}

/** The code, `redirect_uri`, `code_verifier` and resource of the request; the resource defaults to the server's. */
function codeParams(
	ctx: ServerContext,
	params: OAuthParams,
): { code: string; redirectUri: string; verifier: string; resource: string } {
	const invalid = fail('invalid_request');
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
	return { code, redirectUri, verifier, resource };
}

/** What the request must match in the code it spent: each mismatch spends the code too, so a guessed verifier gets one try. */
function checkConsumedCode(
	stored: OAuthCodeRecord,
	expected: {
		readonly clientId: string | undefined;
		readonly redirectUri: string;
		readonly resource: string;
		readonly verifier: string;
	},
): void {
	const grantFailed = fail('invalid_grant');
	if (stored.clientId !== expected.clientId) {
		throw grantFailed('the code was issued to another client');
	}
	if (stored.redirectUri !== expected.redirectUri) {
		throw grantFailed('redirect_uri differs from the authorization request');
	}
	if (stored.resource !== expected.resource) {
		throw grantFailed('resource differs from the authorization request');
	}
	if (!verifyPkce(expected.verifier, stored.codeChallenge)) {
		throw grantFailed('code_verifier does not match the code_challenge');
	}
}

export async function exchangeCode(
	ctx: ServerContext,
	params: OAuthParams,
	credentials: OAuthClientCredentials | null = null,
	dpop?: DPoPRequest,
): Promise<OAuthTokenResponse> {
	const invalid = fail('invalid_request');
	const grantFailed = fail('invalid_grant');

	if (param(params, 'grant_type', invalid) !== 'authorization_code') {
		throw fail('unsupported_grant_type')(
			'grant_type must be authorization_code',
		);
	}
	const { code, redirectUri, verifier, resource } = codeParams(ctx, params);
	// Before the code is consumed: a wrong secret must not burn it.
	const client = await authenticateClient(ctx, params, credentials);
	// Before the code is consumed: a client not registered for the grant must not burn it.
	if (client !== null) assertClientGrant(client, 'authorization_code', fail);
	const clientId = client?.id ?? param(params, 'client_id', invalid);
	// Before the code is consumed: a malformed or undeclared detail must not burn it.
	const asked = await askedAuthorizationDetails(ctx, params, {
		client,
		resourceUrl: resource,
	});
	// Before the code is consumed: a bad proof must not burn it.
	const jkt = await requiredProofJkt(ctx, client, dpop);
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
	checkConsumedCode(stored, { clientId, redirectUri, resource, verifier });
	checkCodeKey(stored.dpopJkt, jkt);
	const standing = await standingAccess(ctx, stored, 'code');
	const { scopes } = standing;
	const accessDetails = narrowedAuthorizationDetails(
		asked,
		standing.authorizationDetails,
		'code',
	);

	const tokens = await mintForGrant(
		ctx,
		stored,
		scopes,
		signingKey,
		now,
		bindingFor(client, jkt),
		{
			refresh: issuesRefreshToken(client),
			// A sign-in: it opens the chain its rotations and exchanges stay in.
			chain: 'new',
			authorizationDetails: standing.authorizationDetails,
			accessAuthorizationDetails: accessDetails,
		},
	);
	const answer = await tokenResponse(ctx, tokens, {
		...stored,
		grantType: 'authorization_code',
		now,
	});
	await storeTokens(ctx, tokens, stored.grantId, now);
	return answer;
}

/** The token endpoint: the grant type picks `exchangeCode`, `exchangeRefreshToken`, `exchangeDeviceCode`, `exchangeToken` or `exchangeClientCredentials`. */
export async function exchange(
	ctx: ServerContext,
	params: OAuthParams,
	credentials: OAuthClientCredentials | null = null,
	dpop?: DPoPRequest,
): Promise<OAuthTokenResponse> {
	const type = param(
		params,
		'grant_type',
		(d) => new OAuthError('invalid_request', d),
	);
	if (type === 'authorization_code')
		return exchangeCode(ctx, params, credentials, dpop);
	if (type === 'refresh_token') {
		return exchangeRefreshToken(ctx, params, credentials, dpop);
	}
	if (type === DEVICE_GRANT)
		return exchangeDeviceCode(ctx, params, credentials, dpop);
	if (type === TOKEN_EXCHANGE_GRANT)
		return exchangeToken(ctx, params, credentials, dpop);
	if (type === CLIENT_CREDENTIALS_GRANT)
		return exchangeClientCredentials(ctx, params, credentials, dpop);
	throw type === undefined
		? new OAuthError('invalid_request', 'grant_type is required')
		: new OAuthError(
				'unsupported_grant_type',
				'grant_type must be authorization_code, refresh_token or a device_code, token-exchange or client_credentials grant the server enables',
			);
}
