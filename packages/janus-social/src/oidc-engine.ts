/**
 * What `oidcProvider`, Google and Microsoft share: an OpenID Connect
 * `SocialProvider` that differs from the next only in where its server comes
 * from and how its claims read.
 */

import type { SocialIdentity, SocialProvider } from '@softistx/janus';
import type * as oauth from 'oauth4webapi';
import { authorizationUrl } from './authorization-url';
import { redeem } from './code-exchange';
import { dpopAlgorithm } from './dpop';
import { inStep, providerError } from './failure';
import type { OidcSecurityOptions, ProviderCredentials } from './options';
import { push, shouldPush } from './pushed-authorization';
import {
	combineStepUp,
	type FixedStepUp,
	stepUpClaims,
	stepUpParams,
} from './step-up';
import { clientAuth, transport } from './transport';

/** One OpenID Connect provider, as its preset describes it. */
export interface OidcEngine {
	readonly credentials: ProviderCredentials;
	/** `pushedAuthorization` and `dpop`, as the application gave them. */
	readonly security?: OidcSecurityOptions;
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
	/** Step-up values every sign-in must meet (`oidcStepUp`); sent with each request and held by `identity`. */
	readonly fixedStepUp?: FixedStepUp;
	/**
	 * Whether a flow's `stepUp` request is sent and the ID token's `acr` and
	 * `auth_time` are reported on the identity: the provider's
	 * `supportsStepUp`. `false` for a server that ignores `acr_values`.
	 */
	readonly perRequestStepUp: boolean;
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
	const dpop = dpopAlgorithm(engine.security?.dpop);
	return {
		supportsStepUp: engine.perRequestStepUp,
		async authorizationUrl(flow) {
			const server = await engine.server();
			const endpoint = server.authorization_endpoint;
			if (endpoint === undefined) {
				throw providerError('authorization URL', 'refused');
			}
			const stepUp = engine.perRequestStepUp
				? stepUpParams(combineStepUp(engine.fixedStepUp ?? {}, flow.stepUp))
				: {};
			const extra = { ...engine.authorizationParams, ...stepUp };
			const url = await authorizationUrl(
				{
					endpoint,
					clientId: credentials.clientId,
					redirectUri: credentials.redirectUri,
					scopes: engine.scopes,
					...(Object.keys(extra).length === 0 ? {} : { extra }),
				},
				flow,
				true,
			);
			if (!shouldPush(server, engine.security?.pushedAuthorization ?? 'auto')) {
				return url;
			}
			return push(
				{
					server,
					clientId: credentials.clientId,
					auth: clientAuth(credentials.clientSecret, methodOf(server)),
					http,
				},
				url,
				endpoint,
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
					...(dpop === undefined ? {} : { dpop }),
					...(serverForTokens === undefined
						? {}
						: { serverForTokens: (answer) => serverForTokens(server, answer) }),
				},
				flow,
			);
			if (claims === undefined) throw providerError('the ID token', 'refused');
			return inStep('the ID token', () => ({
				...engine.identity(claims),
				...(engine.perRequestStepUp ? stepUpClaims(claims) : {}),
			}));
		},
	};
}
