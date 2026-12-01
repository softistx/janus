/** The discovery document (OpenID Connect Discovery §3, RP-Initiated Logout 1.0 §2.1): the OAuth metadata plus what OpenID Connect adds. */

import { DEFAULT_SIGNING_ALG, type OAuthServer } from '@softistx/janus-oauth';
import { releasableClaims, type ScopeClaimsOf } from '../claims/scopes';
import { publicJson } from './respond';

export interface DiscoveryContext {
	readonly scopeClaims: ScopeClaimsOf;
	readonly acrValuesSupported: readonly string[];
	/** Back-channel logout is on: discovery says so. */
	readonly backchannelLogout: boolean;
}

const ID_TOKEN_CLAIMS = [
	'sub',
	'iss',
	'aud',
	'exp',
	'iat',
	'auth_time',
	'nonce',
	'at_hash',
	'amr',
	'acr',
	'sid',
];

/**
 * `metadata` is the OAuth document of the same issuer, merged under the
 * OpenID Connect members. Throws when the server cannot do OpenID Connect:
 * no JWKS (access tokens are opaque) or no `openid` scope on any resource.
 */
export async function discoveryDocument(
	ctx: DiscoveryContext,
	oauth: OAuthServer,
	metadata: Readonly<Record<string, unknown>>,
	userinfoEndpoint: string,
	endSessionEndpoint: string | null,
): Promise<Response> {
	if (oauth.jwks === undefined) {
		throw new Error(
			"createOidcProvider: the server issues opaque access tokens and has no JWKS: give createOAuthServer accessTokens: { format: 'jwt', keys }",
		);
	}
	if (!oauth.scopes.includes('openid')) {
		throw new Error(
			"createOidcProvider: no resource of the server offers the 'openid' scope",
		);
	}
	const published = [
		...new Set((await oauth.jwks()).keys.map((key) => key.alg)),
	];
	// No key published yet: the algorithm the first rotation generates by default.
	const algs = published.length === 0 ? [DEFAULT_SIGNING_ALG] : published;
	return publicJson({
		...metadata,
		issuer: oauth.issuer,
		userinfo_endpoint: userinfoEndpoint,
		...(endSessionEndpoint === null
			? {}
			: { end_session_endpoint: endSessionEndpoint }),
		...(ctx.backchannelLogout
			? {
					backchannel_logout_supported: true,
					backchannel_logout_session_supported: true,
				}
			: {}),
		id_token_signing_alg_values_supported: algs,
		subject_types_supported: ['public'],
		response_types_supported: ['code'],
		...(ctx.acrValuesSupported.length === 0
			? {}
			: { acr_values_supported: [...ctx.acrValuesSupported] }),
		claim_types_supported: ['normal'],
		claims_parameter_supported: false,
		request_parameter_supported: false,
		request_uri_parameter_supported: false,
		claims_supported: [
			...ID_TOKEN_CLAIMS,
			...releasableClaims(await ctx.scopeClaims(oauth.issuer)),
		],
	});
}
