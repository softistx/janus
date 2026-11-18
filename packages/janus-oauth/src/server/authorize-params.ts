/**
 * The parameter checks of an authorization request, shared by `/authorize`
 * (errors redirected once the redirect URI is trusted) and `/par` (errors
 * answered as JSON, never redirected).
 */

import { redirectUriMatches } from '../registration/redirect-uri';
import type { OAuthClientRecord } from '../store/types';
import {
	type AuthenticationHints,
	checkAuthenticationHints,
} from './authentication-hints';
import { requestedAuthorizationDetails } from './authorization-details/request';
import type { OAuthAuthorizationDetail } from './authorization-details/types';
import { assertClientGrant } from './client-grants';
import { dpopJktParam } from './dpop/dpop-jkt';
import { type Fail, fail } from './errors';
import type { OAuthResource } from './option-types';
import type { ServerContext } from './options';
import { type OAuthParams, param } from './params';
import { isCodeChallenge } from './pkce';

/** The longest `state`, `scope` or `nonce` string an authorization request takes (1 KiB). */
export const MAX_PARAM = 1024;

/** The configured resource `url` names, or `invalid_target` for none (RFC 8707). */
export function resolveResource(
	ctx: ServerContext,
	url: string | null,
	fail: Fail,
): { readonly url: string; readonly resource: OAuthResource } {
	if (url === null) {
		throw fail('invalid_target')('resource is required (RFC 8707)');
	}
	const resource = ctx.resources.get(url);
	if (resource === undefined) {
		throw fail('invalid_target')(
			'resource is not one this server issues tokens for',
		);
	}
	return { url, resource };
}

/**
 * The `resource` (RFC 8707), the scopes that resource offers and, when a
 * `client` is given, the authorization details (RFC 9396) it accepts for it.
 * A request needs at least one scope or one detail; without a `client` the
 * parameter is not read and it needs a scope.
 * `maxDetailsBytes` is the cap of the `authorization_details` text.
 */
export async function checkTarget(
	ctx: ServerContext,
	params: OAuthParams,
	fail: Fail,
	details?: {
		readonly client: OAuthClientRecord;
		readonly maxDetailsBytes?: number;
	},
): Promise<{
	readonly resourceUrl: string;
	readonly scopes: string[];
	readonly authorizationDetails: OAuthAuthorizationDetail[];
}> {
	const resourceUrl =
		param(params, 'resource', fail('invalid_target')) ?? ctx.defaultResource;
	const { url: targetUrl, resource } = resolveResource(ctx, resourceUrl, fail);

	const authorizationDetails =
		details === undefined
			? []
			: await requestedAuthorizationDetails(
					ctx,
					{
						params,
						client: details.client,
						resourceUrl: targetUrl,
						resource,
						...(details.maxDetailsBytes === undefined
							? {}
							: { maxBytes: details.maxDetailsBytes }),
					},
					fail,
				);

	const scopeParam = param(params, 'scope', fail('invalid_scope')) ?? '';
	if (scopeParam.length > MAX_PARAM) {
		throw fail('invalid_scope')(`scope is longer than ${MAX_PARAM} characters`);
	}
	const asked = scopeParam.split(' ').filter((scope) => scope !== '');
	const scopes = [...new Set(asked)];
	if (scopes.length === 0 && authorizationDetails.length === 0) {
		throw fail('invalid_scope')(
			resource.authorizationDetails === undefined
				? 'scope is required: ask for at least one scope this resource offers'
				: 'scope or authorization_details is required: ask for at least one scope this resource offers, or an authorization detail',
		);
	}
	const unknown = scopes.find((scope) => !resource.scopes.includes(scope));
	if (unknown !== undefined) {
		throw fail('invalid_scope')(
			'a requested scope is not offered for this resource',
		);
	}
	return { resourceUrl: targetUrl, scopes, authorizationDetails };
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

/** The `redirect_uri`: present and exactly one the client registered. Always a plain refusal (shown, never redirected). */
export function checkRedirectUri(
	client: OAuthClientRecord,
	params: OAuthParams,
): string {
	const redirectUri = param(params, 'redirect_uri', fail('invalid_request'));
	if (redirectUri === undefined) {
		throw fail('invalid_request')('redirect_uri is required');
	}
	if (!redirectUriMatches(redirectUri, client.redirectUris)) {
		throw fail('invalid_request')(
			'redirect_uri is not one the client registered',
		);
	}
	return redirectUri;
}

/** What a request that passed every check carries. */
export interface CheckedAuthorizationParams extends AuthenticationHints {
	readonly redirectUri: string;
	readonly state: string | null;
	/** The resource URL, a key of the server's resources. */
	readonly resource: string;
	readonly scopes: string[];
	/** The validated authorization details (RFC 9396); `[]` when the request has none. */
	readonly authorizationDetails: OAuthAuthorizationDetail[];
	readonly challenge: string;
	readonly nonce: string | undefined;
	/** The `dpop_jkt` (RFC 9449 §10); `undefined` when absent or `dpop` is unset. */
	readonly dpopJkt: string | undefined;
}

/** The request's `state`, or `null`; one over the cap is `invalid_request`, shown, never redirected. */
export function checkState(params: OAuthParams): string | null {
	const state = param(params, 'state', fail('invalid_request')) ?? null;
	if (state !== null && state.length > MAX_PARAM) {
		throw fail('invalid_request')(
			`state is longer than ${MAX_PARAM} characters`,
		);
	}
	return state;
}

/**
 * Checks the parameters of an authorization request for `client`. The
 * `redirect_uri` and `state` refusals are always plain (shown, never
 * redirected); every later one is built by `failFor(redirectUri, state)`, so
 * `/authorize` redirects them and `/par` answers them as JSON. `maxDetailsBytes`
 * caps `authorization_details` (default: the `/authorize` cap, 4 KiB).
 */
export async function checkAuthorizationParams(
	ctx: ServerContext,
	client: OAuthClientRecord,
	params: OAuthParams,
	failFor: (redirectUri: string, state: string | null) => Fail,
	maxDetailsBytes?: number,
): Promise<CheckedAuthorizationParams> {
	const redirectUri = checkRedirectUri(client, params);

	const state = checkState(params);
	const later = failFor(redirectUri, state);
	assertClientGrant(client, 'authorization_code', later);

	if (param(params, 'response_type', later('invalid_request')) !== 'code') {
		throw later('unsupported_response_type')('response_type must be code');
	}

	const { resourceUrl, scopes, authorizationDetails } = await checkTarget(
		ctx,
		params,
		later,
		{
			client,
			...(maxDetailsBytes === undefined ? {} : { maxDetailsBytes }),
		},
	);
	const challenge = checkPkce(params, later);
	const nonce = param(params, 'nonce', later('invalid_request'));
	if (nonce !== undefined && nonce.length > MAX_PARAM) {
		throw later('invalid_request')(
			`nonce is longer than ${MAX_PARAM} characters`,
		);
	}
	const dpopJkt = dpopJktParam(ctx, params, later);
	const hints = checkAuthenticationHints(params, later);
	return {
		redirectUri,
		state,
		resource: resourceUrl,
		scopes,
		authorizationDetails,
		challenge,
		nonce,
		dpopJkt,
		...hints,
	};
}
