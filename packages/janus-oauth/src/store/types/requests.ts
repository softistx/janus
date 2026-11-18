import type { OAuthAuthorizationDetail } from '../../server/authorization-details/types';
import type { OAuthClientId } from './ids';
import type { OAuthRequestOpenId } from './openid';

/**
 * An authorization request waiting for the user's decision: validated at
 * `/authorize`, resumed by the consuming application's consent screen.
 */
export interface OAuthAuthorizationRequestRecord extends OAuthRequestOpenId {
	/** An opaque random id, safe to put in a URL: it is not a secret, it names a pending request. */
	readonly id: string;
	readonly clientId: OAuthClientId;
	readonly redirectUri: string;
	readonly resource: string;
	readonly scopes: readonly string[];
	/** The client's `state`, echoed back; `null` when it sent none. */
	readonly state: string | null;
	readonly codeChallenge: string;
	readonly codeChallengeMethod: 'S256';
	readonly createdAt: Date;
	readonly expiresAt: Date;
	/** The thumbprint of the DPoP key the request announced (`dpop_jkt`, RFC 9449 §10), carried to the code. Absent means none, never `null`. */
	readonly dpopJkt?: string;
	/**
	 * The RFC 9396 authorization details the request asked for, stored and answered verbatim (deep-copied). Absent means none, never `null` or `[]`.
	 */
	readonly authorizationDetails?: readonly OAuthAuthorizationDetail[];
	/** The `acr_values` the request asked for, in order (OpenID Connect Core §3.1.2.1). Absent means none, never `[]`. */
	readonly acrValues?: readonly string[];
	/** The `max_age` in seconds: the longest time since the user last authenticated. Absent means none, never `null`. */
	readonly maxAge?: number;
	/** The `prompt` values the request asked for (`none`, `login`, `consent`, `select_account`). Absent means none, never `[]`. */
	readonly prompt?: readonly string[];
	/** The `login_hint`. Absent means none, never `null`. */
	readonly loginHint?: string;
}
