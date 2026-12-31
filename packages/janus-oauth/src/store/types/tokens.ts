import type { Id } from '@softistx/janus';
import type { OAuthAuthorizationDetail } from '../../server/authorization-details/types';
import type { OAuthClientId, OAuthGrantId, SecretHash } from './ids';
import type { OAuthOpenIdFields } from './openid';

/**
 * The chain a token belongs to: the tokens born of one sign-in (one code or one
 * device exchange), their rotations, the pairs of a tolerated reuse, and the
 * tokens exchanged from any of them. Revoking a refresh token (RFC 7009) ends
 * its chain, not the grant. A store keeps it on every write, rotations
 * included.
 */
export interface OAuthChainField {
	/**
	 * Set once, at the exchange, as a UUIDv7 whose time is the sign-in's, and
	 * copied to every token born of it. Absent on a record written before chains
	 * existed, and on what descends from it: never `null`. Revoking a refresh
	 * token without it revokes the whole grant.
	 */
	readonly chainId?: string;
}

/** An access token, as a store holds it. */
export interface OAuthAccessTokenRecord
	extends OAuthOpenIdFields,
		OAuthChainField {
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
	/**
	 * The actor of a delegated token (RFC 8693 `act`): who acts for `userId`.
	 * Absent means the token is not delegated (an impersonation or a plain
	 * token), never `null`. Not carried by a refresh token.
	 */
	readonly actor?: OAuthTokenActor;
	/**
	 * The RFC 9396 authorization details the access token holds, stored and answered verbatim (deep-copied). Absent means none, never `null` or `[]`.
	 */
	readonly authorizationDetails?: readonly OAuthAuthorizationDetail[];
}

/** Who acts on behalf of the subject of a delegated access token. */
export interface OAuthTokenActor {
	/** The actor's subject: a user id, or the client id when the client itself acts. */
	readonly sub: string;
	/** The client the actor acted through, when known. Absent means unknown, never `null`. */
	readonly clientId?: OAuthClientId;
}

/** A refresh token, as a store holds it: used once, then replaced by its successor. */
export interface OAuthRefreshTokenRecord
	extends OAuthOpenIdFields,
		OAuthChainField {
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
	/**
	 * The RFC 9396 authorization details the refresh token holds, stored and answered verbatim (deep-copied). Absent means none, never `null` or `[]`.
	 */
	readonly authorizationDetails?: readonly OAuthAuthorizationDetail[];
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
