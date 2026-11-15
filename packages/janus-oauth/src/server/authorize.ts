/**
 * Authorization: validate a request (`authorize`), show it (`request`,
 * `consent`), then decide it (`approve`, `deny`). Headless: the application
 * renders the consent screen between the two.
 */

import { redirectUriMatches } from '../registration/redirect-uri';
import { mintOAuthSecret } from '../secrets';
import type {
	OAuthAuthorizationRequestRecord,
	OAuthClientRecord,
} from '../store/types';
import { assertClientGrant } from './client-grants';
import { resolveClient } from './clients';
import { type Fail, fail, OAuthError, type OAuthErrorCode } from './errors';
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

/** The longest `state`, `scope` or `nonce` string `/authorize` takes (1 KiB). */
const MAX_PARAM = 1024;

/** The `resource` (RFC 8707) and the scopes that resource offers. */
export function checkTarget(
	ctx: ServerContext,
	params: OAuthParams,
	fail: Fail,
) {
	const resourceUrl =
		param(params, 'resource', fail('invalid_target')) ?? ctx.defaultResource;
	if (resourceUrl === null) {
		throw fail('invalid_target')('resource is required (RFC 8707)');
	}
	const resource = ctx.resources.get(resourceUrl);
	if (resource === undefined) {
		throw fail('invalid_target')(
			'resource is not one this server issues tokens for',
		);
	}

	const scopeParam = param(params, 'scope', fail('invalid_scope')) ?? '';
	if (scopeParam.length > MAX_PARAM) {
		throw fail('invalid_scope')(`scope is longer than ${MAX_PARAM} characters`);
	}
	const asked = scopeParam.split(' ').filter((scope) => scope !== '');
	const scopes = [...new Set(asked)];
	if (scopes.length === 0) {
		throw fail('invalid_scope')(
			'scope is required: ask for at least one scope this resource offers',
		);
	}
	const unknown = scopes.find((scope) => !resource.scopes.includes(scope));
	if (unknown !== undefined) {
		throw fail('invalid_scope')(
			'a requested scope is not offered for this resource',
		);
	}
	return { resourceUrl, scopes };
}

/** The PKCE challenge: present, well formed, and `S256`. */
function checkPkce(params: OAuthParams, fail: Fail): string {
	const challenge = param(params, 'code_challenge', fail('invalid_request'));
	if (challenge === undefined || !isCodeChallenge(challenge)) {
		throw fail('invalid_request')(
			'code_challenge is required: the base64url SHA-256 of the code verifier',
		);
	}
	if (
		param(params, 'code_challenge_method', fail('invalid_request')) !== 'S256'
	) {
		throw fail('invalid_request')('code_challenge_method must be S256');
	}
	return challenge;
}

export async function authorize(
	ctx: ServerContext,
	params: OAuthParams,
): Promise<AuthorizationView> {
	// Until the client and its redirect URI are checked, an error is shown, never redirected.
	const clientId = param(params, 'client_id', fail('invalid_request'));
	if (clientId === undefined) {
		throw fail('invalid_request')('client_id is required');
	}
	const client = await resolveClient(ctx, clientId);
	if (client === null) throw fail('invalid_client')('unknown client');
	const redirectUri = param(params, 'redirect_uri', fail('invalid_request'));
	if (redirectUri === undefined) {
		throw fail('invalid_request')('redirect_uri is required');
	}
	if (!redirectUriMatches(redirectUri, client.redirectUris)) {
		throw fail('invalid_request')(
			'redirect_uri is not one the client registered',
		);
	}

	const state = param(params, 'state', fail('invalid_request')) ?? null;
	if (state !== null && state.length > MAX_PARAM) {
		throw fail('invalid_request')(
			`state is longer than ${MAX_PARAM} characters`,
		);
	}
	const redirectFail = (code: OAuthErrorCode) => (description: string) =>
		redirected(ctx, redirectUri, state, code, description);
	assertClientGrant(client, 'authorization_code', redirectFail);

	if (
		param(params, 'response_type', redirectFail('invalid_request')) !== 'code'
	) {
		throw redirectFail('unsupported_response_type')(
			'response_type must be code',
		);
	}

	const { resourceUrl, scopes } = checkTarget(ctx, params, redirectFail);
	const challenge = checkPkce(params, redirectFail);
	const nonce = param(params, 'nonce', redirectFail('invalid_request'));
	if (nonce !== undefined && nonce.length > MAX_PARAM) {
		throw redirectFail('invalid_request')(
			`nonce is longer than ${MAX_PARAM} characters`,
		);
	}

	const now = ctx.clock.now();
	const record: OAuthAuthorizationRequestRecord = {
		id: mintOAuthSecret(),
		clientId: client.id,
		redirectUri,
		resource: resourceUrl,
		scopes,
		state,
		...(nonce === undefined ? {} : { nonce }),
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
