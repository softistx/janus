/** The public types of the provider: claims, options and the shapes it answers. */

import type { Duration } from '@softistx/janus';
import type {
	OAuthEndpoints,
	OAuthHandler,
	OAuthIssuers,
	OAuthRoute,
	OAuthServer,
	OAuthTokenResponseHook,
	SigningKeyStore,
} from '@softistx/janus-oauth';
import type { OidcStandardClaims } from './claims/types';

/** The claims of a user: the standard ones, typed, and any claim of your own. */
export type OidcClaims = OidcStandardClaims & {
	readonly [claim: string]: unknown;
};

/** Who `claims` is asked about: the id the access token belongs to. Look the user up with it. */
export interface OidcSubject {
	readonly id: string;
}

/**
 * Where the request came from: the issuer whose server authenticated the
 * token (userinfo) or signed the ID Token. With `issuers()` it is the issuer
 * `resolve` answered, so a partitioned user pool is looked up within it.
 */
export interface OidcClaimsContext {
	/** The issuer identifier, exactly the one the server was given. */
	readonly issuer: string;
}

/** The claim names each scope releases: `{ roles: ['roles'] }`. */
export type OidcScopeClaims = Readonly<Record<string, readonly string[]>>;

export interface OidcProviderOptions {
	/**
	 * The user's claims, given every claim you know: the provider keeps only
	 * those the granted `scopes` release (OpenID Connect Core §5.4). Called for
	 * each userinfo request, and for each ID Token when
	 * `idToken.includeClaims` is on. A failure rejects. The third argument
	 * names the issuer the request went through; a callback may ignore it.
	 */
	readonly claims: (
		user: OidcSubject,
		scopes: readonly string[],
		context: OidcClaimsContext,
	) => OidcClaims | Promise<OidcClaims>;
	/**
	 * Claims your own scopes release, by scope: `{ roles: ['roles'] }`. Added to
	 * the standard `profile`, `email`, `address` and `phone` scopes: a key naming
	 * one of them adds its claims to the standard ones (no duplicates), it never
	 * replaces them. `STANDARD_SCOPE_CLAIMS` is the standard table.
	 *
	 * A function `({ issuer }) => table` (sync or async) gives each issuer its
	 * own table, for tenants that declare their own claims and the scope that
	 * releases them at run time. It is called for every discovery document,
	 * userinfo request, and each ID Token when `idToken.includeClaims` is on,
	 * with the issuer the request went through,
	 * so cache what it reads; a result that is not a table of claim-name lists
	 * is a `TypeError` that rejects the request (a 503 behind the handlers).
	 */
	readonly scopeClaims?:
		| OidcScopeClaims
		| ((
				context: OidcClaimsContext,
		  ) => OidcScopeClaims | Promise<OidcScopeClaims>);
	/**
	 * The Authentication Context Class References the application can reach,
	 * published as `acr_values_supported` in discovery (Discovery §3). Unset
	 * publishes no member. The package keeps `acr_values` on the pending
	 * request (`AuthorizationView.acrValues`); the application decides what
	 * proof each one demands.
	 */
	readonly acrValuesSupported?: readonly string[];
	readonly idToken?: {
		/** How long an ID Token is valid. Default: the access token's lifetime. */
		readonly lifetime?: Duration;
		/** Put the scope claims in the ID Token too (Core §5.4). Default `false`: they are at userinfo. */
		readonly includeClaims?: boolean;
	};
	/** Where userinfo is served: a path from the origin or an absolute URL. Default `<issuer>/userinfo`. */
	readonly paths?: { readonly userinfo?: string };
}

/** What signs the ID Tokens of one issuer. */
export interface OidcTokenSource {
	/** The issuer identifier, exactly the one `createOAuthServer` was given. */
	readonly issuer: string;
	/** The signing keys: the ones the server's `accessTokens.keys` holds. */
	readonly keys: SigningKeyStore;
}

export interface OidcEndpointOptions {
	/** The resource (a key of the server's `resources`) userinfo accepts tokens for. */
	readonly resource: string;
}

export interface OidcIssuersOptions {
	/** The resource userinfo accepts tokens for: one for all issuers, or one per issuer. */
	readonly resource: string | ((issuer: string) => string);
}

/** The handlers of one issuer. */
export interface OidcEndpoints {
	/** `/.well-known/openid-configuration`: the OAuth metadata plus what OpenID Connect adds. */
	readonly discovery: OAuthHandler;
	/** GET and POST with a bearer token: `sub` and the claims the token's scopes release. */
	readonly userinfo: OAuthHandler;
	readonly urls: { readonly discovery: string; readonly userinfo: string };
	/** Both handlers, with method and pathname, to mount in a loop. */
	readonly routes: readonly OAuthRoute[];
}

/** The handlers of several issuers behind `createOAuthIssuers`. */
export interface OidcIssuers {
	/** The response of the discovery or userinfo route of the request's issuer, or `null` for any other request: pass it on to `issuers.handle`. */
	handle(request: Request): Promise<Response | null>;
}

export interface OidcProvider {
	/**
	 * The `tokenResponse` hook for `createOAuthServer`: adds `id_token` when the
	 * granted scopes include `openid`. Make one per issuer.
	 */
	tokenResponse(source: OidcTokenSource): OAuthTokenResponseHook;
	/** Discovery and userinfo for one server. Its issuer must have a `tokenResponse` made. */
	endpoints(
		oauth: OAuthServer,
		oauthEndpoints: OAuthEndpoints,
		options: OidcEndpointOptions,
	): OidcEndpoints;
	/** Discovery and userinfo for the issuers `createOAuthIssuers` serves. */
	issuers(issuers: OAuthIssuers, options: OidcIssuersOptions): OidcIssuers;
}
