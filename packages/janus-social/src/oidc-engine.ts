/**
 * What `oidcProvider`, Google and Microsoft share: an OpenID Connect
 * `SocialProvider` that differs from the next only in where its server comes
 * from and how its claims read.
 */

import type {
	FederatedAmr,
	SocialIdentity,
	SocialProvider,
} from '@softistx/janus';
import type * as oauth from 'oauth4webapi';
import { authorizationUrl } from './authorization-url';
import { type IdTokenSteps, redeem } from './code-exchange';
import { dpopAlgorithm } from './dpop';
import { inStep, providerError } from './failure';
import { hostedDomainParams, requireHostedDomain } from './hosted-domain';
import type { OidcSecurityOptions, ProviderCredentials } from './options';
import { push, shouldPush } from './pushed-authorization';
import {
	combineStepUp,
	type FixedStepUp,
	stepUpClaims,
	stepUpParams,
} from './step-up';
import { clientAuth, transport } from './transport';
import {
	type UserinfoNames,
	type UserinfoSetup,
	withUserinfo,
} from './userinfo';

/**
 * What one exchange or authorization URL runs against: the server, the
 * transport to reach it and, for an upstream connection, the ID token steps.
 */
export interface EngineSession {
	readonly server: oauth.AuthorizationServer;
	readonly http: ReturnType<typeof transport>;
	/** Set for a connection: the signature check is then mandatory. Absent for the presets. */
	readonly idToken?: IdTokenSteps;
}

/** The server a preset reaches (read lazily) or the session a connection runs in, never both. */
export type EngineServer =
	| {
			/** The server, read lazily: discovery, or a fixed description. */
			readonly server: () => Promise<oauth.AuthorizationServer>;
			readonly session?: never;
	  }
	| {
			/**
			 * Looks up the whole session at once, so the server, its transport
			 * and the signature check come from the same lookup.
			 */
			readonly session: () => Promise<EngineSession>;
			readonly server?: never;
	  };

/** One OpenID Connect provider, as its preset describes it. */
export type OidcEngine = EngineServer & EngineBase;

interface EngineBase {
	readonly credentials: ProviderCredentials;
	/** `pushedAuthorization` and `dpop`, as the application gave them. */
	readonly security?: OidcSecurityOptions;
	readonly scopes: readonly string[];
	/** How the secret reaches the token endpoint; by default the method the server lists. */
	readonly authentication?: 'post' | 'basic';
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
	/** The mapping of the ID token's `acr` / `amr` into the session's `amr`. */
	readonly federatedAmr?: FederatedAmr;
	/**
	 * The claim names (e-mail and its flag as a pair, name, picture) to fill from the userinfo endpoint once the ID token is
	 * verified (a connection with `userinfo: true`). Absent: never called.
	 */
	readonly userinfo?: UserinfoNames;
	/**
	 * A connection's `hostedDomain`: the verified ID token's `hd` claim must
	 * be this domain (lowercase ASCII), and `hd` is sent as the request hint; else the sign-in is refused before userinfo
	 * is asked. Absent: not consulted.
	 */
	readonly hostedDomain?: string;
	/** The account the validated ID token's claims describe. */
	readonly identity: (claims: oauth.IDToken) => SocialIdentity;
}

/** The method the server takes for the secret: `post` when it lists it, else `basic`. */
function methodOf(server: oauth.AuthorizationServer): 'post' | 'basic' {
	const listed = server.token_endpoint_auth_methods_supported;
	if (listed === undefined) return 'basic';
	return listed.includes('client_secret_post') ? 'post' : 'basic';
}

/** The identity of the validated ID token's claims, after the optional userinfo fill. */
async function identityFrom(
	engine: OidcEngine,
	setup: UserinfoSetup,
	tokens: oauth.TokenEndpointResponse,
	claims: oauth.IDToken,
): Promise<SocialIdentity> {
	const known = await withUserinfo(engine.userinfo, setup, tokens, claims);
	return inStep('the ID token', () => ({
		...engine.identity(known),
		...(engine.perRequestStepUp ? stepUpClaims(claims) : {}),
	}));
}

/** The parameters the authorization URL carries beside the standard ones: the preset's, the `hd` hint and the step-up. */
function requestParams(
	engine: OidcEngine,
	requested: Parameters<typeof combineStepUp>[1],
): Readonly<Record<string, string>> {
	const stepUp = engine.perRequestStepUp
		? stepUpParams(combineStepUp(engine.fixedStepUp ?? {}, requested))
		: {};
	const merged = {
		...engine.authorizationParams,
		...hostedDomainParams(engine.hostedDomain),
		...stepUp,
	};
	const preset = engine.authorizationParams?.['max_age'];
	if (preset !== undefined && stepUp['max_age'] !== undefined) {
		// both must hold: the smaller `max_age`, as `combineStepUp` does
		merged['max_age'] = String(
			Math.min(Number(preset), Number(stepUp['max_age'])),
		);
	}
	return merged;
}

/** Builds the `SocialProvider` of an OpenID Connect engine. */
export function createOidcProvider(engine: OidcEngine): SocialProvider {
	const { credentials } = engine;
	const dpop = dpopAlgorithm(engine.security?.dpop);
	const open = async (): Promise<EngineSession> =>
		engine.session === undefined
			? {
					server: await engine.server(),
					http: transport(credentials.fetch, credentials.timeout),
				}
			: engine.session();
	const methodFor = (server: oauth.AuthorizationServer) =>
		engine.authentication ?? methodOf(server);
	return {
		supportsStepUp: engine.perRequestStepUp,
		...(engine.federatedAmr === undefined
			? {}
			: { federatedAmr: engine.federatedAmr }),
		async authorizationUrl(flow) {
			const { server, http } = await open();
			const endpoint = server.authorization_endpoint;
			if (endpoint === undefined) {
				throw providerError('authorization URL', 'refused');
			}
			const extra = requestParams(engine, flow.stepUp);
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
					auth: clientAuth(credentials.clientSecret, methodFor(server)),
					http,
				},
				url,
				endpoint,
			);
		},
		async exchange(flow) {
			const { server, http, idToken } = await open();
			const { serverForTokens } = engine;
			const { claims, tokens } = await redeem(
				{
					clientId: credentials.clientId,
					auth: clientAuth(credentials.clientSecret, methodFor(server)),
					redirectUri: credentials.redirectUri,
					http,
					server,
					oidc: true,
					...(idToken === undefined ? {} : { idToken }),
					...(dpop === undefined ? {} : { dpop }),
					...(serverForTokens === undefined
						? {}
						: { serverForTokens: (answer) => serverForTokens(server, answer) }),
				},
				flow,
			);
			if (claims === undefined) throw providerError('the ID token', 'refused');
			requireHostedDomain(claims, engine.hostedDomain);
			const setup = { server, http, clientId: credentials.clientId };
			return identityFrom(engine, setup, tokens, claims);
		},
	};
}
