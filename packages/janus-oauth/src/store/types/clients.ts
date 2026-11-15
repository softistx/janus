import type { OAuthClientId, SecretHash } from './ids';

/** How a client came to be known: registered by itself, or read from its metadata document. */
export type OAuthClientSource = 'registered' | 'metadata';

/** How a client proves who it is at the token endpoint: not at all (a public client, PKCE only), or HTTP Basic (RFC 6749 §2.3.1). */
export type OAuthClientAuthMethod = 'none' | 'client_secret_basic';

/** A grant type a client may use at the token endpoint. */
export type OAuthClientGrantType =
	| 'authorization_code'
	| 'refresh_token'
	| 'urn:ietf:params:oauth:grant-type:device_code';

/** A client application allowed to ask for authorization. */
export interface OAuthClientRecord {
	readonly id: OAuthClientId;
	readonly name: string;
	/** Exact-match redirect URIs; a request naming another is refused. */
	readonly redirectUris: readonly string[];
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
	 * The grant types the client may use. Absent means both
	 * (`authorization_code` and `refresh_token`): a client written before the
	 * field existed keeps working. The device grant is **never implied**: a
	 * client takes it only by listing
	 * `urn:ietf:params:oauth:grant-type:device_code`.
	 */
	readonly grantTypes?: readonly OAuthClientGrantType[];
}
