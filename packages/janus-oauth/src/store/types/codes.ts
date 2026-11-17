import type { Id } from '@softistx/janus';
import type { OAuthAuthorizationDetail } from '../../server/authorization-details/types';
import type { OAuthClientId, OAuthGrantId, SecretHash } from './ids';
import type { OAuthOpenIdFields } from './openid';

/** An authorization code, as a store holds it: single use, bound to its request. */
export interface OAuthCodeRecord extends OAuthOpenIdFields {
	/** The key: `sha256(code)`. */
	readonly codeHash: SecretHash;
	readonly clientId: OAuthClientId;
	readonly userId: Id;
	readonly grantId: OAuthGrantId;
	readonly redirectUri: string;
	readonly resource: string;
	readonly scopes: readonly string[];
	readonly codeChallenge: string;
	readonly codeChallengeMethod: 'S256';
	readonly createdAt: Date;
	readonly expiresAt: Date;
	/** When the code was spent; `null` while it stands. Set by `consumeOAuthCode`, never by the caller. */
	readonly consumedAt: Date | null;
	/** The thumbprint of the DPoP key the request announced (`dpop_jkt`, RFC 9449 §10); the token request must prove that key. Absent means none, never `null`. */
	readonly dpopJkt?: string;
	/**
	 * The RFC 9396 authorization details the code carries, stored and answered verbatim (deep-copied). Absent means none, never `null` or `[]`.
	 */
	readonly authorizationDetails?: readonly OAuthAuthorizationDetail[];
}

/** What `consumeOAuthCode` answers. */
export type OAuthCodeConsumption =
	| { readonly status: 'consumed'; readonly code: OAuthCodeRecord }
	/**
	 * The code was spent before: a replay. The record is answered so the
	 * server can revoke the grant it opened (`code.grantId`), as RFC 9700
	 * asks.
	 */
	| { readonly status: 'replayed'; readonly code: OAuthCodeRecord }
	/** No such code, or it lapsed. */
	| { readonly status: 'absent' };
