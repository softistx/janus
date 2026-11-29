/** The redirect URI checks of an RFC 7591 request: the rules, then the application's policy. */

import { OAuthError } from '../server/errors';
import { type ClientMetadata, invalid, stringList } from './client-metadata';
import { postLogoutProblem } from './post-logout';
import { redirectUriAllowed, redirectUriProblem } from './redirect-uri';

const MAX_REDIRECT_URIS = 10;

/**
 * The request's redirect URIs once they pass the rules and the policy;
 * `invalid_redirect_uri` otherwise. A client that cannot use the
 * authorization code grant (`redirectable` false: its `grant_types` lack
 * `authorization_code`) may send none: `[]`.
 */
export function checkedRedirectUris(
	metadata: ClientMetadata,
	policy: 'open' | { readonly redirectUris: readonly string[] },
	redirectable = true,
): readonly string[] {
	let uris: readonly string[] | undefined;
	try {
		uris = stringList(metadata, 'redirect_uris');
	} catch {
		uris = undefined; // not a list of strings: the same refusal as no list
	}
	if (!redirectable && (uris === undefined || uris.length === 0)) return [];
	if (
		uris === undefined ||
		uris.length === 0 ||
		uris.length > MAX_REDIRECT_URIS
	) {
		throw new OAuthError(
			'invalid_redirect_uri',
			`redirect_uris must be a list of 1 to ${MAX_REDIRECT_URIS} URIs`,
		);
	}
	for (const uri of uris) {
		const problem = redirectUriProblem(uri);
		if (problem !== null) {
			throw new OAuthError(
				'invalid_redirect_uri',
				`redirect_uris: a URI ${problem}`,
			);
		}
		if (policy !== 'open' && !redirectUriAllowed(uri, policy.redirectUris)) {
			throw new OAuthError(
				'invalid_redirect_uri',
				'redirect_uris: a URI is not one this server accepts',
			);
		}
	}
	return uris;
}

/**
 * The request's `post_logout_redirect_uris` once they pass the rules and the
 * policy (the same list `redirect_uris` is held to); `invalid_client_metadata`
 * otherwise (RFC 7591 §3.2.2). `undefined` when the request sent none.
 */
export function checkedPostLogoutUris(
	metadata: ClientMetadata,
	policy: 'open' | { readonly redirectUris: readonly string[] },
): readonly string[] | undefined {
	const uris = stringList(metadata, 'post_logout_redirect_uris');
	if (uris === undefined) return undefined;
	const problem = postLogoutProblem(uris);
	if (problem !== null) {
		throw invalid(`post_logout_redirect_uris: ${problem}`);
	}
	if (
		policy !== 'open' &&
		uris.some((uri) => !redirectUriAllowed(uri, policy.redirectUris))
	) {
		throw invalid(
			'post_logout_redirect_uris: a URI is not one this server accepts',
		);
	}
	return uris;
}
