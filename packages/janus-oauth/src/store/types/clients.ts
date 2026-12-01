import type { OAuthClientId, SecretHash } from './ids';

/** How a client came to be known: registered by itself, or read from its metadata document. */
export type OAuthClientSource = 'registered' | 'metadata';

/** Which clients `countClients` counts: those of one `source`, or all of them without. */
export interface OAuthClientCountOptions {
	readonly source?: OAuthClientSource;
}

/** How a client proves who it is at the token endpoint: not at all (a public client, PKCE only), or HTTP Basic (RFC 6749 §2.3.1). */
export type OAuthClientAuthMethod = 'none' | 'client_secret_basic';

/** The device authorization grant's `grant_type` (RFC 8628 §3.4): the URN a client lists in `grantTypes` and a device sends at the token endpoint. */
export const DEVICE_GRANT = 'urn:ietf:params:oauth:grant-type:device_code';

/** The token exchange grant's `grant_type` (RFC 8693 §2.1): the URN a confidential client lists in `grantTypes` and sends at the token endpoint. Never implied by a missing list. */
export const TOKEN_EXCHANGE_GRANT =
	'urn:ietf:params:oauth:grant-type:token-exchange';

/** The client credentials grant's `grant_type` (RFC 6749 §4.4): a confidential client asks for a token of its own, with no user. Never implied by a missing list. */
export const CLIENT_CREDENTIALS_GRANT = 'client_credentials';

/** Every grant type a client may use at the token endpoint, in the order messages name them. */
export const OAUTH_CLIENT_GRANT_TYPES = [
	'authorization_code',
	'refresh_token',
	DEVICE_GRANT,
	TOKEN_EXCHANGE_GRANT,
	CLIENT_CREDENTIALS_GRANT,
] as const;

/** A grant type a client may use at the token endpoint. */
export type OAuthClientGrantType = (typeof OAUTH_CLIENT_GRANT_TYPES)[number];

/** A client application allowed to ask for authorization. */
export interface OAuthClientRecord {
	readonly id: OAuthClientId;
	readonly name: string;
	/** Exact-match redirect URIs; a request naming another is refused. */
	readonly redirectUris: readonly string[];
	/**
	 * Exact-match URIs the end user may be sent back to after an RP-initiated
	 * logout (`post_logout_redirect_uris`, OpenID Connect RP-Initiated Logout
	 * 1.0 §3). **Never implied**: absent or `[]` means none, so a logout request
	 * naming one is refused. A store keeps the list as written; absent stays
	 * absent.
	 */
	readonly postLogoutRedirectUris?: readonly string[];
	/**
	 * Where the provider POSTs a logout token when the end user's session ends
	 * (`backchannel_logout_uri`, OpenID Connect Back-Channel Logout 1.0 §2.2): an
	 * absolute `https:` URL. **Never implied**: absent means the client takes no
	 * back-channel logout. A store keeps it as written; absent stays absent.
	 */
	readonly backchannelLogoutUri?: string;
	/**
	 * Whether the logout token must carry `sid`
	 * (`backchannel_logout_session_required`). Absent means `false`. A store
	 * keeps `false` as `false` and absent as absent.
	 */
	readonly backchannelLogoutSessionRequired?: boolean;
	readonly source: OAuthClientSource;
	readonly createdAt: Date;
	/** When a `metadata` client must be fetched again; `null` for a registered one. */
	readonly expiresAt: Date | null;
	/** Absent means `'none'`: a public client. */
	readonly tokenEndpointAuthMethod?: OAuthClientAuthMethod;
	/**
	 * `sha256(secret)` of a `client_secret_basic` client (`hashOAuthSecret`);
	 * the secret itself is shown once at creation and kept nowhere. Absent for
	 * a public client.
	 */
	readonly secretHash?: SecretHash;
	/**
	 * The grant types the client may use, **enforced**: the authorization
	 * endpoint and the `authorization_code`, `refresh_token` and device token
	 * grants answer `unauthorized_client` for a grant the client does not list.
	 * Absent means `authorization_code` and `refresh_token`: a client written
	 * before the field existed keeps working. An explicit list is taken as
	 * written, so a client that refreshes lists `refresh_token`. The device
	 * grant is **never implied**: a client takes it only by listing
	 * `urn:ietf:params:oauth:grant-type:device_code`. The token exchange and
	 * `client_credentials` grants are never implied either.
	 */
	readonly grantTypes?: readonly OAuthClientGrantType[];
	/**
	 * `true` when the client must push its authorization requests (RFC 9126
	 * §6.2: `require_pushed_authorization_requests`): `/authorize` refuses a
	 * request without a `request_uri`. Absent and `false` both mean not
	 * required, but a store keeps them as written. Never set for a client
	 * metadata document client. A server with pushed requests off cannot serve
	 * such a client at `/authorize`.
	 */
	readonly requirePushedAuthorizationRequests?: boolean;
	/**
	 * `true` when the client's access tokens must be DPoP-bound (RFC 9449 §5.2:
	 * `dpop_bound_access_tokens`). Absent and `false` both mean not required,
	 * but a store keeps them as written.
	 */
	readonly dpopBoundAccessTokens?: boolean;
	/**
	 * The authorization detail types (RFC 9396 §10.2: `authorization_details_types`)
	 * the client may use. **Never implied**: absent means none, and a request
	 * for a type outside the list is `invalid_authorization_details`. A store
	 * keeps the list as written and answers it back; absent stays absent.
	 */
	readonly authorizationDetailsTypes?: readonly string[];
	/**
	 * The scopes the client may ask for at the **`client_credentials` grant**
	 * (RFC 6749 §4.4); no other grant reads it. **Never implied**: absent or
	 * `[]` means none, so every `client_credentials` request is
	 * `invalid_scope`. A request is cut to this list and to what the resource
	 * offers (RFC 6749 §3.3). A store keeps the list as written; absent stays
	 * absent.
	 */
	readonly allowedScopes?: readonly string[];
	/**
	 * The scopes a `client_credentials` request that names no `scope` gets:
	 * a subset of `allowedScopes` (cut to what the resource offers). Absent
	 * means such a request is `invalid_scope`.
	 */
	readonly defaultScopes?: readonly string[];
}
