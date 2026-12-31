/** The token endpoint's token exchange grant (RFC 8693): trade a subject token for a new access token that acts for its user. */

import {
	type OAuthAccessTokenRecord,
	type OAuthClientRecord,
	TOKEN_EXCHANGE_GRANT,
} from '../../store/types';
import {
	authenticateClient,
	type OAuthClientCredentials,
} from '../client-auth';
import { assertClientGrant, clientGrantTypes } from '../client-grants';
import { bindingFor } from '../dpop/binding';
import type { DPoPRequest } from '../dpop/endpoint-proof';
import { requiredProofJkt } from '../dpop/required';
import { fail, OAuthError } from '../errors';
import { emitOAuthEvent } from '../events';
import type { OAuthTokenResponse } from '../exchange';
import type { ServerContext } from '../options';
import { type OAuthParams, param } from '../params';
import { assertSubjectStands } from '../revoke-chain';
import { tokenResponse } from '../token-response';
import { mintForGrant, signingKeyFor, storeTokens } from '../tokens';
import { resolveActor } from './actor';
import type { TokenExchangeContext } from './options';
import { decideExchange } from './policy';
import { resolveSubject } from './subject';
import { resolveTarget } from './target';
import { ACCESS_TOKEN_TYPE } from './token-pair';

/** The exchange settings, or `unsupported_grant_type` when the grant is off. */
function requireTokenExchange(
	exchange: ServerContext['tokenExchange'],
): TokenExchangeContext {
	if (exchange === false) {
		throw new OAuthError(
			'unsupported_grant_type',
			'the token exchange grant is not enabled on this server',
		);
	}
	return exchange;
}

/** `requested_token_type` is optional; when sent it must be the access-token URN, the only type issued. */
function checkRequestedType(params: OAuthParams): void {
	const invalid = fail('invalid_request');
	const type = param(params, 'requested_token_type', invalid);
	if (type !== undefined && type !== ACCESS_TOKEN_TYPE) {
		throw invalid(`requested_token_type must be ${ACCESS_TOKEN_TYPE}`);
	}
}

/**
 * A token exchange never takes `authorization_details`: the new token inherits
 * the subject's, narrowed by the policy, so a request that asks is `invalid_request`.
 */
function refuseAuthorizationDetails(params: OAuthParams): void {
	const invalid = fail('invalid_request');
	if (param(params, 'authorization_details', invalid) !== undefined) {
		throw invalid(
			"authorization_details is not accepted at token exchange: the new token inherits the subject token's, narrowed by the policy",
		);
	}
}

type Subject = Awaited<ReturnType<typeof resolveSubject>>;

interface Issue {
	readonly client: OAuthClientRecord;
	readonly jkt: string | undefined;
	readonly subject: Subject;
	readonly target: ReturnType<typeof resolveTarget>;
	readonly decision: Awaited<ReturnType<typeof decideExchange>>;
	readonly actor: Awaited<ReturnType<typeof resolveActor>>;
	readonly now: Date;
}

/**
 * Re-reads the exchanging client after the token is stored: a deletion or a
 * loss of the grant may have run between the first check and the insert. Then
 * the token just stored is revoked and the exchange is `invalid_grant`. A
 * `revokeForClient` sweep that ran in that window is not seen: it leaves the
 * client record alone. `OAuthServer.deleteClient` deletes the record first,
 * then sweeps, so this re-read sees its deletion.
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
		clientGrantTypes(after).includes(TOKEN_EXCHANGE_GRANT)
	) {
		return;
	}
	await ctx.store.revokeAccessToken(stored.tokenHash, now);
	throw new OAuthError(
		'invalid_grant',
		'the exchanging client was deleted or lost the token exchange grant',
	);
}

/** Mint under the subject's grant, build the response, then store: nothing is stored unless every step before it passed. */
async function issueExchanged(
	ctx: ServerContext,
	i: Issue,
): Promise<OAuthTokenResponse> {
	const { client, subject, target, decision, now } = i;
	const signingKey = await signingKeyFor(ctx, now);
	const lifetimeMs = Math.min(
		ctx.accessTokenMs,
		subject.token.expiresAt.getTime() - now.getTime(),
	);
	const tokens = await mintForGrant(
		ctx,
		{
			grantId: subject.token.grantId,
			userId: subject.token.userId,
			clientId: client.id,
			resource: target.resource,
			// The subject's session, so that ending it ends this token too. Only the
			// record holds it: no claim and no answer carries it.
			...(subject.token.sid === undefined ? {} : { sid: subject.token.sid }),
		},
		decision.scopes,
		signingKey,
		now,
		bindingFor(client, i.jkt),
		{
			refresh: false,
			// The subject's chain: ending its sign-in ends this token too.
			chain: { chainId: subject.token.chainId },
			authorizationDetails: decision.authorizationDetails,
			lifetimeMs,
			...(decision.mode === 'delegation' ? { actor: i.actor } : {}),
		},
	);
	const answer = await tokenResponse(ctx, tokens, {
		grantType: TOKEN_EXCHANGE_GRANT,
		grantId: subject.token.grantId,
		userId: subject.token.userId,
		clientId: client.id,
		resource: target.resource,
		now,
	});
	await storeTokens(ctx, tokens, subject.token.grantId, now);
	await assertSubjectStands(
		ctx,
		subject.token.tokenHash,
		tokens.pair.accessToken,
		now,
	);
	await assertClientStillExchanges(
		ctx,
		client.id,
		tokens.pair.accessToken,
		now,
	);
	await emitOAuthEvent(ctx, {
		type: 'oauth.token.exchanged',
		clientId: client.id,
		userId: subject.token.userId,
		data: {
			grantId: subject.token.grantId,
			resource: target.resource,
			mode: decision.mode,
			scopes: [...tokens.pair.accessToken.scopes],
		},
	});
	return answer;
}

/**
 * The exchange, validated end to end before anything is minted or stored:
 * the client is confidential and registered for the grant, the proof (if any)
 * is checked once and its key must hold the subject and the actor token, the
 * policy decides the mode, and the scopes are cut to what the subject token
 * still holds. **One proof per request**: a subject token and an actor token
 * bound to different keys can never be exchanged together, both must be
 * bound to the proof's key (or unbound).
 *
 * The new token lives under the subject token's grant (revoking it revokes
 * the new token), is issued to the exchanging client, never has a refresh
 * token, and never outlives the subject token. It carries the subject token's
 * `sid`, so `revokeSession` ends it too.
 */
export async function exchangeToken(
	ctx: ServerContext,
	params: OAuthParams,
	credentials: OAuthClientCredentials | null = null,
	dpop?: DPoPRequest,
): Promise<OAuthTokenResponse> {
	const exchange = requireTokenExchange(ctx.tokenExchange);
	if (
		param(params, 'grant_type', fail('invalid_request')) !==
		TOKEN_EXCHANGE_GRANT
	) {
		throw fail('unsupported_grant_type')(
			`grant_type must be ${TOKEN_EXCHANGE_GRANT}`,
		);
	}
	// Confidential only: `store.upsertClient` bypasses the registration rule, so it is checked here too.
	const client = await authenticateClient(ctx, params, credentials, {
		confidential: true,
	});
	if (client === null) {
		throw new OAuthError('invalid_client', 'client authentication failed');
	}
	assertClientGrant(client, TOKEN_EXCHANGE_GRANT, fail);
	checkRequestedType(params);
	refuseAuthorizationDetails(params);
	const jkt = await requiredProofJkt(ctx, client, dpop);

	const subject = await resolveSubject(ctx, params, jkt);
	const actor = await resolveActor(ctx, params, client.id, jkt);
	const target = resolveTarget(ctx, params, subject);
	const decision = await decideExchange(exchange, {
		clientId: client.id,
		subject,
		actor:
			param(params, 'actor_token', fail('invalid_request')) === undefined
				? null
				: actor,
		target,
	});

	const now = ctx.clock.now();
	if (subject.token.expiresAt.getTime() <= now.getTime()) {
		throw fail('invalid_grant')('the subject token has lapsed');
	}
	const answer = await issueExchanged(ctx, {
		client,
		jkt,
		subject,
		target,
		decision,
		actor,
		now,
	});
	return { ...answer, issued_token_type: ACCESS_TOKEN_TYPE };
}
