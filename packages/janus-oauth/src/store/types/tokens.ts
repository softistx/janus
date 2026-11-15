import type { Id } from '@softistx/janus';
import type { OAuthClientId, OAuthGrantId, SecretHash } from './ids';
import type { OAuthOpenIdFields } from './openid';

/** An access token, as a store holds it. */
export interface OAuthAccessTokenRecord extends OAuthOpenIdFields {
	/** The key: `sha256(token)`. */
	readonly tokenHash: SecretHash;
	readonly grantId: OAuthGrantId;
	readonly userId: Id;
	readonly clientId: OAuthClientId;
	readonly resource: string;
	readonly scopes: readonly string[];
	readonly createdAt: Date;
	readonly expiresAt: Date;
	readonly revokedAt: Date | null;
	/** The JWK SHA-256 thumbprint (RFC 7638) of the DPoP key the token is bound to (RFC 9449 `cnf.jkt`). Absent means not bound, never `null`. */
	readonly jkt?: string;
}

/** A refresh token, as a store holds it: used once, then replaced by its successor. */
export interface OAuthRefreshTokenRecord extends OAuthOpenIdFields {
	/** The key: `sha256(token)`. */
	readonly tokenHash: SecretHash;
	readonly grantId: OAuthGrantId;
	readonly userId: Id;
	readonly clientId: OAuthClientId;
	readonly resource: string;
	readonly scopes: readonly string[];
	readonly createdAt: Date;
	/** The sliding expiry: the server moves it forward at each rotation. */
	readonly expiresAt: Date;
	/** The cap no rotation passes: the first token of the chain plus the absolute lifetime. */
	readonly absoluteExpiresAt: Date;
	/** When this token was exchanged for its successor; `null` while it stands. Set by `rotateRefreshToken`. */
	readonly rotatedAt: Date | null;
	readonly revokedAt: Date | null;
	/** The DPoP key thumbprint the refresh token is bound to (a public client's); the successor inherits it. Absent means not bound, never `null`. */
	readonly jkt?: string;
}

/** What `rotateRefreshToken` answers. */
export type OAuthRotation =
	| { readonly status: 'rotated'; readonly previous: OAuthRefreshTokenRecord }
	/**
	 * The token was already exchanged: a stolen token replayed, or a client
	 * that lost its answer. Nothing was written; the record is answered so the
	 * server can revoke the grant (`previous.grantId`).
	 */
	| { readonly status: 'reused'; readonly previous: OAuthRefreshTokenRecord }
	/** No such token, or it lapsed or was revoked. Nothing was written. */
	| { readonly status: 'absent' };

/** The pair `rotateRefreshToken` stores in place of the token it spends. */
export interface OAuthTokenPair {
	readonly accessToken: OAuthAccessTokenRecord;
	readonly refreshToken: OAuthRefreshTokenRecord;
}
