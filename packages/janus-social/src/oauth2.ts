/** `oauth2Provider`: a plain OAuth 2.0 provider, read with its access token. */

import type { SocialProvider } from '@softistx/janus';
import { authorizationUrl } from './authorization-url';
import { checkCredentials, checkScopes, requireHttps } from './check-options';
import { redeem } from './code-exchange';
import { inStep, providerError } from './failure';
import type { OAuth2ProviderOptions } from './options';
import { clientAuth, fetcher, transport } from './transport';

/**
 * A provider that speaks OAuth 2.0 and no OpenID Connect: no ID token, no
 * discovery, so you give both endpoints and `identity`, which reads the
 * account with the access token. PKCE `S256` and `state` are used; there is no
 * `nonce`. **`identity` is the only thing that vouches for the e-mail**:
 * answer `emailVerified: true` only for an address the provider itself says
 * its account holds.
 */
export function oauth2Provider(options: OAuth2ProviderOptions): SocialProvider {
	const where = 'oauth2Provider';
	const authorization = requireHttps(
		where,
		'authorizationEndpoint',
		options.authorizationEndpoint,
	);
	requireHttps(where, 'tokenEndpoint', options.tokenEndpoint);
	checkCredentials(where, options);
	const scopes = checkScopes(where, options.scopes);
	if (typeof options.identity !== 'function') {
		throw new TypeError(`${where}: "identity" must be a function`);
	}
	const method = options.clientAuthentication ?? 'post';
	if (method !== 'post' && method !== 'basic') {
		throw new TypeError(
			`${where}: "clientAuthentication" must be 'post' or 'basic'`,
		);
	}
	const server = {
		issuer: authorization.origin,
		authorization_endpoint: options.authorizationEndpoint,
		token_endpoint: options.tokenEndpoint,
	};
	const http = transport(options.fetch, options.timeout);
	return {
		authorizationUrl: (flow) =>
			authorizationUrl(
				{
					endpoint: options.authorizationEndpoint,
					clientId: options.clientId,
					redirectUri: options.redirectUri,
					scopes,
				},
				flow,
				false,
			),
		async exchange(flow) {
			const { tokens } = await redeem(
				{
					clientId: options.clientId,
					auth: clientAuth(options.clientSecret, method),
					redirectUri: options.redirectUri,
					http,
					server,
					oidc: false,
				},
				flow,
			);
			const accessToken = tokens.access_token;
			if (typeof accessToken !== 'string' || accessToken === '') {
				throw providerError('the token response', 'refused');
			}
			return inStep('the account request', () =>
				options.identity(accessToken, fetcher(options.fetch, options.timeout)),
			);
		},
	};
}
