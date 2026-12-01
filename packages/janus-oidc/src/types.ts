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

/** What `endSession` is asked: the end user a valid `id_token_hint` names, to log out. */
export interface OidcEndSessionContext {
	/** The logout request, for the session cookie the application reads. Its form body, if any, is still unread. */
	readonly request: Request;
	/** The issuer the request went through. */
	readonly issuer: string;
	/** The hint's `sub`: the user the relying party wants logged out. */
	readonly subject: string;
	/** The hint's `sid`, when the ID Token carried one. */
	readonly sid?: string;
	/** The client the hint was issued to (its `aud`). */
	readonly clientId: string;
}

/** What `endSession` answers: the session was ended, or it belongs to someone else and nothing was ended. */
export type OidcEndSessionResult = 'ended' | 'otherUser';

/**
 * Why a logout needs the end user's confirmation instead of going ahead:
 * no hint, a hint that is not this issuer's (or contradicts `client_id`), a
 * valid hint with several audiences and no `client_id`, or a session of
 * another user.
 */
export type OidcConfirmReason =
	| 'missingHint'
	| 'invalidHint'
	| 'ambiguousClient'
	| 'otherUser';

/** What `confirm` is asked: render or redirect to the application's page; it ends the session itself once the user agrees. */
export interface OidcConfirmContext {
	readonly request: Request;
	readonly issuer: string;
	readonly reason: OidcConfirmReason;
	/** The user the hint names; `null` without a valid hint. */
	readonly subject: string | null;
	/** The client the request names (`client_id`, or the hint's `aud`); `null` when it names none. */
	readonly clientId: string | null;
	/** Where to send the user once logged out: the checked `post_logout_redirect_uri` with its `state`, else `defaultRedirect`. Always an absolute URL the provider already validated. */
	readonly redirectTo: string;
	/** The request's `logout_hint`, untrusted. */
	readonly logoutHint?: string;
	/** The request's `ui_locales`, untrusted. */
	readonly uiLocales?: string;
}

/** RP-initiated logout (OpenID Connect RP-Initiated Logout 1.0): the hooks and the page it falls back to. */
export interface OidcEndSessionOptions {
	/**
	 * Ends the end user's session when the `id_token_hint` is valid (signed by
	 * this issuer, expiry ignored). Answer `'otherUser'`, ending nothing, when
	 * the browser's session is another user's: `confirm` then runs. A failure
	 * rejects.
	 */
	readonly endSession: (
		context: OidcEndSessionContext,
	) => OidcEndSessionResult | Promise<OidcEndSessionResult>;
	/**
	 * The answer when the hint is missing, invalid or names another user: the
	 * application's own page (or a redirect to it). Nothing was ended.
	 */
	readonly confirm: (
		context: OidcConfirmContext,
	) => Response | Promise<Response>;
	/**
	 * Where the user lands when the request names no `post_logout_redirect_uri`:
	 * a path from the issuer's origin or an absolute `https:` URL (`http:` on
	 * localhost).
	 */
	readonly defaultRedirect: string;
}

/** Back-channel logout (OpenID Connect Back-Channel Logout 1.0): how the logout tokens are delivered. Every member is optional: `{}` turns it on with the defaults. */
export interface OidcBackchannelLogoutOptions {
	/** The transport. Default: the global `fetch`. Inject one to test, or one that refuses private addresses: the URIs come from client registrations. It is called with `redirect: 'manual'` and an abort signal. */
	readonly fetch?: (input: string, init: RequestInit) => Promise<Response>;
	/** How long one attempt may take. Default `'5s'`. */
	readonly timeout?: Duration;
	/** Attempts after the first when a client's server fails (a network error, a timeout, a 5xx, a 408 or a 429); a 4xx is final. `0` makes one attempt. Default `2`, at most `5`. */
	readonly retries?: number;
	/** The pause before the first retry, doubled for each next one. Default `'1s'`. */
	readonly retryDelay?: Duration;
	/** How long a logout token is valid. Default `'2m'`. */
	readonly tokenLifetime?: Duration;
}

/** What `backchannelLogout` is asked: the user whose session ended, and the clients that hold one. */
export interface OidcBackchannelLogoutRequest {
	/** The user, as `sub` of the ID Tokens (the id `claims` is asked about). */
	readonly subject: string;
	/** The session that ended, as the `sid` the ID Tokens carried. Needed by the clients that registered `backchannel_logout_session_required`; without it those are skipped. Leave it out to log the user out of every session of those clients. */
	readonly sid?: string;
	/** The clients the user has a session with: this package does not keep sessions, the application's own records say which. A client with no `backchannel_logout_uri` is skipped. */
	readonly clientIds: readonly string[];
}

/** Why a client was not sent a logout token. */
export type OidcBackchannelLogoutSkip =
	| 'unknownClient'
	| 'noUri'
	| 'sidRequired';

/** What happened to one client: `delivered` (a 2xx answer), `failed` (after the retries, or at once for a 4xx), or `skipped`. */
export interface OidcBackchannelLogoutResult {
	readonly clientId: string;
	readonly outcome: 'delivered' | 'failed' | 'skipped';
	/** Why it was skipped. */
	readonly reason?: OidcBackchannelLogoutSkip;
	/** How many POSTs were made; `0` when none was. */
	readonly attempts: number;
	/** The client's last HTTP status, when it answered. */
	readonly status?: number;
	/** What went wrong, for a `failed` one. */
	readonly error?: string;
}

export interface OidcProviderOptions {
	/**
	 * Turns on back-channel logout: the `backchannelLogout` function, and
	 * `backchannel_logout_supported` and `backchannel_logout_session_supported`
	 * in discovery. Unset: none of them exists.
	 */
	readonly backchannelLogout?: OidcBackchannelLogoutOptions;
	/**
	 * Turns on RP-initiated logout: the endpoint, its route and
	 * `end_session_endpoint` in discovery. Unset: none of them exists.
	 */
	readonly endSession?: OidcEndSessionOptions;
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
	readonly paths?: {
		readonly userinfo?: string;
		/** Where the end-session endpoint is served; default `<issuer>/end-session`. Only with `endSession`. */
		readonly endSession?: string;
	};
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
	/** GET and POST: RP-initiated logout; present only with the `endSession` option. */
	readonly endSession?: OAuthHandler;
	readonly urls: {
		readonly discovery: string;
		readonly userinfo: string;
		/** Present only with the `endSession` option. */
		readonly endSession?: string;
	};
	/** Every handler, with method and pathname, to mount in a loop. */
	readonly routes: readonly OAuthRoute[];
}

/** The handlers of several issuers behind `createOAuthIssuers`. */
export interface OidcIssuers {
	/** The response of the discovery, userinfo or end-session route of the request's issuer, or `null` for any other request: pass it on to `issuers.handle`. */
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
	/**
	 * Sends each client of `request.clientIds` that registered a
	 * `backchannel_logout_uri` a logout token signed with the issuer's current
	 * key, and answers one result per client, in order. Call it when a user is
	 * disabled or a session is revoked. A client's failure is its result, never
	 * a throw; it rejects for a wrong request (`TypeError`) or no current
	 * signing key. Needs the `backchannelLogout` option (a `TypeError`
	 * otherwise) and a `tokenResponse` made for the server's issuer.
	 */
	backchannelLogout(
		oauth: OAuthServer,
		request: OidcBackchannelLogoutRequest,
	): Promise<readonly OidcBackchannelLogoutResult[]>;
}
