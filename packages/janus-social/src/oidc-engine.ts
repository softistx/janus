/**
 * What `oidcProvider`, Google and Microsoft share: an OpenID Connect
 * `SocialProvider` that differs from the next only in where its server comes
 * from and how its claims read.
 */

import type { SocialIdentity, SocialProvider } from '@softistx/janus';
import type * as oauth from 'oauth4webapi';
import { authorizationUrl } from './authorization-url';
import { redeem } from './code-exchange';
import { inStep, providerError } from './failure';
import type { ProviderCredentials } from './options';
import { clientAuth, transport } from './transport';

/** One OpenID Connect provider, as its preset describes it. */
export interface OidcEngine {
	readonly credentials: ProviderCredentials;
	readonly scopes: readonly string[];
	/** The server, read lazily: discovery, or a fixed description. */
	readonly server: () => Promise<oauth.AuthorizationServer>;
	/** Parameters the authorization URL carries beside the standard ones. */
	readonly authorizationParams?: Readonly<Record<string, string>>;
	/** For a server whose issuer is known only from the token response. */
	readonly serverForTokens?: (
		server: oauth.AuthorizationServer,
		answer: Response,
	) => Promise<oauth.AuthorizationServer>;
	/** The account the validated ID token's claims describe. */
	readonly identity: (claims: oauth.IDToken) => SocialIdentity;
}

/** The method the server takes for the secret: `post` when it lists it, else `basic`. */
function methodOf(server: oauth.AuthorizationServer): 'post' | 'basic' {
	const listed = server.token_endpoint_auth_methods_supported;
	if (listed === undefined) return 'basic';
	return listed.includes('client_secret_post') ? 'post' : 'basic';
}

/** Builds the `SocialProvider` of an OpenID Connect engine. */
export function createOidcProvider(engine: OidcEngine): SocialProvider {
	const { credentials } = engine;
	const http = transport(credentials.fetch, credentials.timeout);
	return {
		async authorizationUrl(flow) {
			const server = await engine.server();
			const endpoint = server.authorization_endpoint;
			if (endpoint === undefined) {
				throw providerError('authorization URL', 'refused');
			}
			return authorizationUrl(
				{
					endpoint,
					clientId: credentials.clientId,
					redirectUri: credentials.redirectUri,
					scopes: engine.scopes,
					...(engine.authorizationParams === undefined
						? {}
						: { extra: engine.authorizationParams }),
				},
				flow,
				true,
			);
		},
		async exchange(flow) {
			const server = await engine.server();
			const { serverForTokens } = engine;
			const { claims } = await redeem(
				{
					clientId: credentials.clientId,
					auth: clientAuth(credentials.clientSecret, methodOf(server)),
					redirectUri: credentials.redirectUri,
					http,
					server,
					oidc: true,
					...(serverForTokens === undefined
						? {}
						: { serverForTokens: (answer) => serverForTokens(server, answer) }),
				},
				flow,
			);
			if (claims === undefined) throw providerError('the ID token', 'refused');
			return inStep('the ID token', () => engine.identity(claims));
		},
	};
}
