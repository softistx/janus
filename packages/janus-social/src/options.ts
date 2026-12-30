/** The options of every provider this package builds. */

import type { FederatedAmr, SocialIdentity } from '@softistx/janus';

/**
 * The `fetch` a provider calls the identity provider with: the global one
 * when absent. Typed narrower than `typeof fetch` so a plain function fits.
 */
export type SocialFetch = (
	input: string | URL | Request,
	init?: RequestInit,
) => Promise<Response>;

/** What every provider needs to be a client of the identity provider. */
export interface ProviderCredentials {
	/** The client id the identity provider issued for this application. */
	readonly clientId: string;
	/** The client secret that goes with it. Never logged, never put in an error. */
	readonly clientSecret: string;
	/**
	 * The callback URL registered with the identity provider. **It must be
	 * exactly the one registered there**, scheme, host, port and path. `https`,
	 * or `http` on a loopback host while developing.
	 */
	readonly redirectUri: string;
	/** Replaces the global `fetch` for every request to the identity provider. */
	readonly fetch?: SocialFetch;
	/**
	 * Milliseconds each request to the identity provider may take, its body
	 * included. `10000` when absent. A request past it fails as a
	 * `PROVIDER_ERROR` with the reason `'unreachable'`.
	 */
	readonly timeout?: number;
}

/**
 * Options whose client secret is given as its value (`clientSecret`) or as the
 * path of a file holding it (`clientSecretFile`), never both. The file is read
 * once, when the provider is built, with the checks of `readSecretFile`.
 */
export type SecretSource<Options extends ProviderCredentials> =
	| (Options & { readonly clientSecretFile?: never })
	| (Omit<Options, 'clientSecret'> & {
			readonly clientSecretFile: string;
			readonly clientSecret?: never;
	  });

/** The algorithms a DPoP key may use. */
export type DpopAlgorithm = 'ES256' | 'EdDSA';

/** What the OpenID Connect presets add for servers with stricter rules (RFC 9126, RFC 9449). */
export interface OidcSecurityOptions {
	/**
	 * Pushed authorization requests (RFC 9126). `'auto'` (the default) pushes
	 * when the server's discovery says `require_pushed_authorization_requests`.
	 * `'always'` pushes whenever the server lists a
	 * `pushed_authorization_request_endpoint`, and fails with `PROVIDER_ERROR`
	 * when it lists none. The URL then carries only `client_id` and `request_uri`.
	 */
	readonly pushedAuthorization?: 'auto' | 'always';
	/**
	 * Sender-constrain the tokens with DPoP (RFC 9449): the token request carries
	 * a proof signed by a fresh, non-extractable key pair made for that exchange.
	 * `true` means `ES256`. Off when absent.
	 */
	readonly dpop?: true | { readonly algorithm: DpopAlgorithm };
}

/** An OpenID Connect provider found through its discovery document. */
export interface OidcProviderOptions
	extends ProviderCredentials,
		OidcSecurityOptions {
	/** The issuer URL (`https`), whose `/.well-known/openid-configuration` is read on first use. */
	readonly issuer: string;
	/** Scopes to ask for; `openid` is always added. `['openid', 'email', 'profile']` when absent. */
	readonly scopes?: readonly string[];
	/**
	 * Maps the ID token's `acr` / `amr` claims into the session's `amr`
	 * (`FederatedAmr` in `@softistx/janus`): `{ acr: { 'urn:example:mfa':
	 * ['mfa'] } }`. Absent, only `fed` is recorded. Trust the issuer before
	 * mapping its claims: the ID token's signature and issuer are checked,
	 * its claims are then taken as the issuer's word.
	 */
	readonly federatedAmr?: FederatedAmr;
}

/** What a plain OAuth 2.0 provider tells the core about the account. */
export type OAuth2Identity = SocialIdentity;

/** A plain OAuth 2.0 provider: no ID token, so you say how to read the account. */
export interface OAuth2ProviderOptions extends ProviderCredentials {
	/** The provider's authorization endpoint (`https`). */
	readonly authorizationEndpoint: string;
	/** The provider's token endpoint (`https`). */
	readonly tokenEndpoint: string;
	/** Scopes to ask for. */
	readonly scopes: readonly string[];
	/** How the client secret is sent to the token endpoint. `'post'` when absent. */
	readonly clientAuthentication?: 'post' | 'basic';
	/**
	 * Reads the account with the access token. It is given the `fetch` to use
	 * (yours, when you passed one). Throw to refuse; anything but a `SocialError`
	 * becomes a `PROVIDER_ERROR`.
	 */
	readonly identity: (
		accessToken: string,
		fetch: SocialFetch,
	) => Promise<OAuth2Identity>;
}

/** Google, through OpenID Connect. */
export interface GoogleOptions extends ProviderCredentials {
	/** Only accounts of this Google Workspace domain. Checked on the ID token's `hd`, not only asked for. */
	readonly hostedDomain?: string;
}

/** GitHub, through OAuth 2.0. */
export type GithubOptions = ProviderCredentials;

/** Microsoft identity platform (Entra ID and personal accounts), through OpenID Connect. */
export interface MicrosoftOptions extends ProviderCredentials {
	/**
	 * Whose accounts may sign in: `'common'` (any, the default), `'organizations'`,
	 * `'consumers'`, a tenant id (a GUID) or a verified domain.
	 */
	readonly tenant?: string;
}

/** An OpenID Connect tenant that can require a step-up (`acr`, `max_age`). */
export interface OidcStepUpOptions
	extends ProviderCredentials,
		OidcSecurityOptions {
	/** The tenant's issuer URL (`https`), whose `/.well-known/openid-configuration` is read on first use. */
	readonly issuer: string;
	/**
	 * Authentication context class references to ask for (`acr_values`, space
	 * joined). Non-empty. The sign-in is refused unless the ID token's `acr` is
	 * one of them.
	 */
	readonly acrValues?: readonly string[];
	/**
	 * Seconds since the visitor last authenticated (`max_age`), a non-negative
	 * integer. The sign-in is refused unless the ID token's `auth_time` is a
	 * number no older than that.
	 */
	readonly maxAge?: number;
	/**
	 * Maps the ID token's `acr` / `amr` claims into the session's `amr`
	 * (`FederatedAmr` in `@softistx/janus`): `{ acr: { 'urn:example:mfa':
	 * ['mfa'] } }`. Absent, only `fed` is recorded. Trust the issuer before
	 * mapping its claims: the ID token's signature and issuer are checked,
	 * its claims are then taken as the issuer's word.
	 */
	readonly federatedAmr?: FederatedAmr;
}

/** "Sign in with Clavix": the options of `clavixProvider`. */
export interface ClavixProviderOptions {
	/** The Clavix tenant's issuer URL (`https`). */
	readonly issuer: string;
	/** The client id Clavix issued for this application. */
	readonly clientId: string;
	/**
	 * The path of a file holding the client secret, read once when the
	 * provider is built. Only its owner may access it (`chmod 600`); a secret is
	 * never an option value, so it never reaches a log or a config dump.
	 */
	readonly clientSecretFile: string;
	/** The callback URL registered with Clavix, byte for byte. `https`, or `http` on a loopback host. */
	readonly redirectUri: string;
	/** Scopes to ask for; `openid` is always added. `['openid', 'email', 'profile']` when absent. */
	readonly scopes?: readonly string[];
	/**
	 * Trust Clavix's word on the user's factors. The ID token's signature is
	 * verified against the issuer's keys; when its `acr` or `amr` shows a
	 * second factor (Clavix's `urn:clavix:acr:mfa`, `phr` or an `amr` of `mfa`)
	 * and its `auth_time` is within `mfaMaxAge`, `mfa` is recorded in the
	 * session's `amr` and the core skips the application's own second-factor
	 * step for a user who signs in through a link that already existed (the
	 * first link by e-mail is always challenged). Off when absent.
	 */
	readonly trustProviderMfa?: boolean;
	/**
	 * With `trustProviderMfa`: the most seconds since the visitor authenticated
	 * (`max_age`, sent to Clavix) for its second factor to count. A positive
	 * integer; `43200` (12 hours) when absent. An ID token without an
	 * `auth_time`, or an older one, is challenged by the application's own
	 * second factor, never refused.
	 */
	readonly mfaMaxAge?: number;
	/** Replaces the global `fetch` for every request to Clavix. */
	readonly fetch?: SocialFetch;
	/** Milliseconds each request to Clavix may take. `10000` when absent. */
	readonly timeout?: number;
}
