/** The token endpoint's `client_credentials` grant (RFC 6749 §4.4): a confidential client asks for an access token of its own. */

import { mintId } from '@softistx/janus';
import {
	CLIENT_CREDENTIALS_GRANT,
	type OAuthAccessTokenRecord,
	type OAuthClientRecord,
} from '../store/types';
import { MAX_PARAM, resolveResource } from './authorize-params';
import { authenticateClient, type OAuthClientCredentials } from './client-auth';
import { assertClientGrant, clientGrantTypes } from './client-grants';
import { bindingFor } from './dpop/binding';
import type { DPoPRequest } from './dpop/endpoint-proof';
import { requiredProofJkt } from './dpop/required';
import { fail, OAuthError } from './errors';
import { emitOAuthEvent } from './events';
import type { OAuthTokenResponse } from './exchange';
import type { ServerContext } from './options';
import { type OAuthParams, param } from './params';
import { tokenResponse } from './token-response';
import { mintForGrant, signingKeyFor, storeTokens } from './tokens';

/** The scopes the request asks for: `scope` split on spaces, or `null` when it names none. */
function askedScopes(params: OAuthParams): readonly string[] | null {
	const invalid = fail('invalid_scope');
	const scope = param(params, 'scope', invalid);
	if (scope === undefined) return null;
	if (scope.length > MAX_PARAM) {
		throw invalid(`scope is longer than ${MAX_PARAM} characters`);
	}
	const asked = [...new Set(scope.split(' ').filter((s) => s !== ''))];
	if (asked.length === 0) throw invalid('scope names no scope');
	return asked;
}

/**
 * What the token holds: the scopes asked for (the client's defaults when none
 * is asked), each one the resource offers, cut to the client's `allowedScopes`
 * (RFC 6749 §3.3 lets the server issue fewer). A scope the resource does not
 * offer is `invalid_scope`; so is an empty result.
 */
function grantedScopes(
	asked: readonly string[] | null,
	defaults: readonly string[],
	allowed: readonly string[],
	offered: readonly string[],
): string[] {
	const invalid = fail('invalid_scope');
	const wanted = asked ?? defaults.filter((s) => offered.includes(s));
	if (asked === null && wanted.length === 0) {
		throw invalid(
			'scope is required: this client has no default scope the resource offers',
		);
	}
	if (wanted.some((s) => !offered.includes(s))) {
		throw invalid('scope names a scope the resource does not offer');
	}
	const scopes = wanted.filter((s) => allowed.includes(s)).sort();
	if (scopes.length === 0) {
		throw invalid('no scope is left: this client may not ask for them');
	}
	return scopes;
}

/**
 * The grant a client-only token stands under: one per client and resource,
 * `userId` the client's own id, holding every scope the client may ask for on
 * the resource so that concurrent requests with different scopes never
 * narrow each other. Reopened at each request (it clears a revocation: the
 * client is still registered for the grant, and a revoke sweeps its tokens).
 */
function openClientGrant(
	ctx: ServerContext,
	clientId: string,
	resource: string,
	scopes: readonly string[],
	now: Date,
) {
	return ctx.store.upsertGrant({
		id: mintId(),
		userId: clientId,
		clientId,
		resource,
		scopes: [...scopes],
		createdAt: now,
		updatedAt: now,
		revokedAt: null,
	});
}

/** What `validatedRequest` settles, before anything is minted or stored. */
interface ValidRequest {
	readonly client: OAuthClientRecord;
	/** The resource (its URL) the token is for. */
	readonly target: string;
	/** What the token holds. */
	readonly scopes: readonly string[];
	/** What the client may ask for on the resource: the grant holds all of it. */
	readonly allowed: readonly string[];
	readonly jkt: string | undefined;
}

/**
 * The request, validated end to end before anything is minted or stored: the
 * client is confidential (authenticated as at every other grant: Basic) and
 * registered for the grant, the `resource` (RFC 8707, else the server's
 * default) is one the server serves and that opted in to this grant, the
 * proof (if any, or if the client requires one) is checked, and the scopes are
 * cut to the client's.
 */
async function validatedRequest(
	ctx: ServerContext,
	params: OAuthParams,
	credentials: OAuthClientCredentials | null,
	dpop: DPoPRequest | undefined,
): Promise<ValidRequest> {
	if (!ctx.clientCredentials) {
		throw new OAuthError(
			'unsupported_grant_type',
			'the client_credentials grant is not enabled on this server',
		);
	}
	const invalid = fail('invalid_request');
	if (param(params, 'grant_type', invalid) !== CLIENT_CREDENTIALS_GRANT) {
		throw fail('unsupported_grant_type')(
			`grant_type must be ${CLIENT_CREDENTIALS_GRANT}`,
		);
	}
	// Confidential only: `store.upsertClient` bypasses the registration rule, so it is checked here too.
	const client = await authenticateClient(ctx, params, credentials, {
		confidential: true,
	});
	if (client === null) {
		throw new OAuthError('invalid_client', 'client authentication failed');
	}
	assertClientGrant(client, CLIENT_CREDENTIALS_GRANT, fail);
	if (param(params, 'authorization_details', invalid) !== undefined) {
		throw invalid(
			'authorization_details is not accepted by the client_credentials grant',
		);
	}
	const url =
		param(params, 'resource', fail('invalid_target')) ?? ctx.defaultResource;
	const { url: target, resource } = resolveResource(ctx, url, fail);
	if (resource.clientCredentials !== true) {
		throw fail('invalid_target')(
			'this resource does not accept the client_credentials grant (resources[url].clientCredentials)',
		);
	}
	const allowed = (client.allowedScopes ?? []).filter((s) =>
		resource.scopes.includes(s),
	);
	const scopes = grantedScopes(
		askedScopes(params),
		client.defaultScopes ?? [],
		allowed,
		resource.scopes,
	);
	const jkt = await requiredProofJkt(ctx, client, dpop);
	return { client, target, scopes, allowed: [...allowed].sort(), jkt };
}

/**
 * Re-reads the client after the token is stored: a deletion or a loss of the
 * grant may have run between the first check and the insert. Then the token
 * just stored is revoked and the request is `unauthorized_client`.
 * `OAuthServer.deleteClient` deletes the record first, then sweeps, so this
 * re-read sees its deletion.
 */
async function assertClientStillExchanges(
	ctx: ServerContext,
	clientId: string,
	stored: OAuthAccessTokenRecord,
	now: Date,
): Promise<void> {
	const after = await ctx.store.findClient(clientId);
	if (
		after !== null &&
		clientGrantTypes(after).includes(CLIENT_CREDENTIALS_GRANT)
	) {
		return;
	}
	await ctx.store.revokeAccessToken(stored.tokenHash, now);
	throw new OAuthError(
		'unauthorized_client',
		'the client was deleted or lost the client_credentials grant',
	);
}

/** Mints under the client's grant, builds the response, then stores: nothing is stored unless every step before it passed. */
async function issue(
	ctx: ServerContext,
	v: ValidRequest,
): Promise<OAuthTokenResponse> {
	const { client, target, scopes } = v;
	const now = ctx.clock.now();
	const signingKey = await signingKeyFor(ctx, now);
	const grant = await openClientGrant(ctx, client.id, target, v.allowed, now);
	const tokens = await mintForGrant(
		ctx,
		{
			grantId: grant.id,
			userId: client.id,
			clientId: client.id,
			resource: target,
		},
		scopes,
		signingKey,
		now,
		bindingFor(client, v.jkt),
		// The client's own token: no refresh token, so no chain to end.
		{ refresh: false, chain: { chainId: undefined } },
	);
	const answer = await tokenResponse(ctx, tokens, {
		grantType: CLIENT_CREDENTIALS_GRANT,
		grantId: grant.id,
		userId: client.id,
		clientId: client.id,
		resource: target,
		now,
	});
	await storeTokens(ctx, tokens, grant.id, now);
	await assertClientStillExchanges(
		ctx,
		client.id,
		tokens.pair.accessToken,
		now,
	);
	const issued = [...tokens.pair.accessToken.scopes];
	await emitOAuthEvent(ctx, {
		type: 'oauth.token.issued',
		clientId: client.id,
		data: { grantId: grant.id, resource: target, scopes: issued },
	});
	return answer;
}

/**
 * The grant (RFC 6749 §4.4): a confidential client asks for an access token of
 * its own. The token's subject is the client id, it has no refresh token and
 * no authorization details, and a DPoP-bound client or proof binds it. The
 * resource must opt in (`resources[url].clientCredentials`).
 */
export async function exchangeClientCredentials(
	ctx: ServerContext,
	params: OAuthParams,
	credentials: OAuthClientCredentials | null = null,
	dpop?: DPoPRequest,
): Promise<OAuthTokenResponse> {
	return issue(ctx, await validatedRequest(ctx, params, credentials, dpop));
}
