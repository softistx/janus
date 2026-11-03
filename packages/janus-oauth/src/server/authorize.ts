/**
 * Authorization: validate a request (`authorize`), show it (`request`,
 * `consent`), then decide it (`approve`, `deny`). Headless: the application
 * renders the consent screen between the two.
 */

import { assertFresh, mintId } from '@nxgt/janus';
import { hashOAuthSecret, mintOAuthSecret } from '../secrets';
import type {
	OAuthAuthorizationRequestRecord,
	OAuthClientRecord,
} from '../store/types';
import { OAuthError, type OAuthErrorCode } from './errors';
import type { ServerContext } from './options';
import { type OAuthParams, param, redirectWith } from './params';
import { isCodeChallenge } from './pkce';

/** An authorization request waiting for the user's decision: what a consent screen shows. */
export interface AuthorizationView {
	/** Name it in the consent form's action; not a secret. */
	readonly requestId: string;
	readonly client: { readonly id: string; readonly name: string };
	readonly resource: string;
	/** The scopes the client asked for; `approve` may allow a subset. */
	readonly scopes: readonly string[];
	readonly redirectUri: string;
	readonly expiresAt: Date;
}

/** Who approves: a signed-in user, or the `Authenticated` that `authenticate` or `consent` answered. */
export type OAuthApprover =
	| { readonly id: string }
	| {
			readonly via: 'session';
			readonly user: { readonly id: string };
			readonly session: {
				readonly authenticatedAt: Date;
				readonly userId: string;
			};
	  };

export interface ApproveOptions {
	/** The scopes the user allows: a subset of those asked for. Default: all of them. */
	readonly scopes?: readonly string[];
}

export interface Redirection {
	/** Send the user agent here (302). */
	readonly redirectTo: string;
}

export interface Approved extends Redirection {
	readonly grantId: string;
}

function view(
	request: OAuthAuthorizationRequestRecord,
	client: OAuthClientRecord,
): AuthorizationView {
	return {
		requestId: request.id,
		client: { id: client.id, name: client.name },
		resource: request.resource,
		scopes: [...request.scopes],
		redirectUri: request.redirectUri,
		expiresAt: request.expiresAt,
	};
}

/** An error redirected to the client's checked redirect URI (RFC 6749 §4.1.2.1, RFC 9207). */
function redirected(
	ctx: ServerContext,
	redirectUri: string,
	state: string | null | undefined,
	code: OAuthErrorCode,
	description: string,
): OAuthError {
	return new OAuthError(code, description, {
		redirectTo: redirectWith(redirectUri, {
			error: code,
			error_description: description,
			state,
			iss: ctx.issuer,
		}),
	});
}

export async function authorize(
	ctx: ServerContext,
	params: OAuthParams,
): Promise<AuthorizationView> {
	// Until the client and its redirect URI are checked, an error is shown, never redirected.
	const shown = (code: OAuthErrorCode) => (description: string) =>
		new OAuthError(code, description);
	const clientId = param(params, 'client_id', shown('invalid_request'));
	if (clientId === undefined) {
		throw shown('invalid_request')('client_id is required');
	}
	const client = await ctx.store.findClient(clientId);
	if (client === null) throw shown('invalid_client')('unknown client');
	const redirectUri = param(params, 'redirect_uri', shown('invalid_request'));
	if (redirectUri === undefined) {
		throw shown('invalid_request')('redirect_uri is required');
	}
	if (!client.redirectUris.includes(redirectUri)) {
		throw shown('invalid_request')(
			'redirect_uri is not one the client registered',
		);
	}

	const state = param(params, 'state', shown('invalid_request')) ?? null;
	const fail = (code: OAuthErrorCode) => (description: string) =>
		redirected(ctx, redirectUri, state, code, description);

	if (param(params, 'response_type', fail('invalid_request')) !== 'code') {
		throw fail('unsupported_response_type')('response_type must be "code"');
	}

	const resourceUrl = param(params, 'resource', fail('invalid_target'));
	if (resourceUrl === undefined) {
		throw fail('invalid_target')('resource is required (RFC 8707)');
	}
	const resource = ctx.resources.get(resourceUrl);
	if (resource === undefined) {
		throw fail('invalid_target')(
			'resource is not one this server issues tokens for',
		);
	}

	const asked = (param(params, 'scope', fail('invalid_scope')) ?? '')
		.split(' ')
		.filter((scope) => scope !== '');
	const scopes = [...new Set(asked)];
	const unknown = scopes.find((scope) => !resource.scopes.includes(scope));
	if (unknown !== undefined) {
		throw fail('invalid_scope')(
			`scope "${unknown}" is not offered for this resource`,
		);
	}

	const challenge = param(params, 'code_challenge', fail('invalid_request'));
	if (challenge === undefined || !isCodeChallenge(challenge)) {
		throw fail('invalid_request')(
			'code_challenge is required: the base64url SHA-256 of the code verifier',
		);
	}
	if (
		param(params, 'code_challenge_method', fail('invalid_request')) !== 'S256'
	) {
		throw fail('invalid_request')('code_challenge_method must be "S256"');
	}

	const now = ctx.clock.now();
	const record: OAuthAuthorizationRequestRecord = {
		id: mintOAuthSecret(),
		clientId: client.id,
		redirectUri,
		resource: resourceUrl,
		scopes,
		state,
		codeChallenge: challenge,
		codeChallengeMethod: 'S256',
		createdAt: now,
		expiresAt: new Date(now.getTime() + ctx.requestMs),
	};
	await ctx.store.insertAuthorizationRequest(record);
	return view(record, client);
}

/** The pending request `id` names, or `null` when it is unknown, decided, or lapsed. */
export async function request(
	ctx: ServerContext,
	id: string,
): Promise<AuthorizationView | null> {
	const record = await ctx.store.findAuthorizationRequest(id);
	if (record === null || record.expiresAt <= ctx.clock.now()) return null;
	const client = await ctx.store.findClient(record.clientId);
	return client === null ? null : view(record, client);
}

export async function approve(
	ctx: ServerContext,
	who: OAuthApprover,
	id: string,
	options: ApproveOptions,
): Promise<Approved> {
	const gone = () =>
		new OAuthError(
			'invalid_request',
			'the authorization request is unknown, already decided, or lapsed',
		);
	const userId = 'via' in who ? who.user.id : who.id;
	if (ctx.freshWithin !== undefined) {
		if (!('via' in who)) {
			throw new TypeError(
				'approve: freshWithin is set, so pass the Authenticated that consent() or auth.authenticate() answered, not a bare user',
			);
		}
		assertFresh(who.session, ctx.freshWithin, ctx.clock);
	}

	const pending = await ctx.store.findAuthorizationRequest(id);
	const now = ctx.clock.now();
	if (pending === null || pending.expiresAt <= now) throw gone();
	const scopes = [...new Set(options.scopes ?? pending.scopes)].sort();
	const extra = scopes.find((scope) => !pending.scopes.includes(scope));
	if (extra !== undefined) {
		throw new OAuthError(
			'invalid_scope',
			`scope "${extra}" was not asked for: a user may allow fewer scopes, never more`,
		);
	}
	// Only one concurrent caller gets the record: a double-submitted consent decides once.
	const taken = await ctx.store.consumeAuthorizationRequest(id, now);
	if (taken === null) throw gone();

	const grant = await ctx.store.upsertGrant({
		id: mintId(),
		userId,
		clientId: taken.clientId,
		resource: taken.resource,
		scopes,
		createdAt: now,
		updatedAt: now,
		revokedAt: null,
	});
	const code = mintOAuthSecret();
	await ctx.store.insertOAuthCode({
		codeHash: hashOAuthSecret(code),
		clientId: taken.clientId,
		userId,
		grantId: grant.id,
		redirectUri: taken.redirectUri,
		resource: taken.resource,
		scopes,
		codeChallenge: taken.codeChallenge,
		codeChallengeMethod: 'S256',
		createdAt: now,
		expiresAt: new Date(now.getTime() + ctx.codeMs),
		consumedAt: null,
	});
	return {
		grantId: grant.id,
		redirectTo: redirectWith(taken.redirectUri, {
			code,
			state: taken.state,
			iss: ctx.issuer,
		}),
	};
}

export async function deny(
	ctx: ServerContext,
	id: string,
): Promise<Redirection> {
	const taken = await ctx.store.consumeAuthorizationRequest(
		id,
		ctx.clock.now(),
	);
	if (taken === null) {
		throw new OAuthError(
			'invalid_request',
			'the authorization request is unknown, already decided, or lapsed',
		);
	}
	return {
		redirectTo: redirectWith(taken.redirectUri, {
			error: 'access_denied',
			error_description: 'the user denied the request',
			state: taken.state,
			iss: ctx.issuer,
		}),
	};
}
