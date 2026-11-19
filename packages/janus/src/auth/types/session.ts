/**
 * A session as application code sees it, who a request belongs to, and what
 * a session token is read from.
 *
 * Part of what `janus()` hands back; `./index` gathers it.
 */

import type { ApiKeyBound } from '../port/types/api-keys';
import type { SessionRecord } from '../port/types/sessions';
import type { ApiKey, UserApiKey } from './api-keys';

/** A session, as application code sees it: everything but the token's hash. */
export type Session = Omit<SessionRecord, 'tokenHash' | 'amr'> & {
	/**
	 * The RFC 8176 methods proved: at the sign-in, extended by each step-up.
	 * `[]` for a session stored before this field existed. With
	 * `authenticatedAt`, the time of the last proof, what an OAuth approval
	 * needs for `amr`, `acr` and `auth_time`.
	 */
	readonly amr: readonly string[];
};

/** Who a request belongs to. */
export interface Authenticated<U> {
	/** Told apart from a key by this field: `'session'`. */
	readonly via: 'session';
	readonly user: U;
	readonly session: Session;
	/** The token the request presented. */
	readonly token: string;
	/**
	 * Whether this call renewed the session. When it did, `session.expiresAt`
	 * moved: send the cookie again with `auth.cookie.serialize(token, session)`.
	 */
	readonly renewed: boolean;
}

/**
 * Who a request belongs to when it presented an API key. It has **no
 * session**: nothing was signed in, so nothing is fresh and nothing renews.
 */
export interface KeyAuthenticated<U> {
	readonly via: 'apiKey';
	readonly user: U;
	/** The key that authenticated the request. */
	readonly apiKey: UserApiKey;
	/**
	 * The key's scopes, as `apiKey.scopes`: `null` for an unscoped key. Janus
	 * does not enforce them; the application does.
	 */
	readonly scopes: readonly string[] | null;
	/**
	 * The object the key is bound to, as `apiKey.bound`: `null` for an unbound
	 * key. Janus does not enforce it; the application does.
	 */
	readonly bound: ApiKeyBound | null;
	readonly session: null;
	/** The token the request presented. */
	readonly token: string;
	readonly renewed: false;
}

/**
 * Who a request belongs to when it presented a **service key**: an object's
 * key with no user. Answered only to `authenticate(request, { apiKey: true,
 * service: true })`; without `service`, a service key is anonymous.
 */
export interface ServiceKeyAuthenticated {
	readonly via: 'serviceKey';
	/** No user: the key belongs to `bound`. Told apart from a user's key by `via`. */
	readonly user: null;
	readonly apiKey: ApiKey;
	/** What the key may do, never `null`. Janus does not enforce them; the application does. */
	readonly scopes: readonly string[];
	/** The object that owns the key. The application pins the request to it. */
	readonly bound: ApiKeyBound;
	readonly session: null;
	/** The token the request presented. */
	readonly token: string;
	readonly renewed: false;
}

/** Whoever a request belongs to: a session, or an API key. Narrow on `via`. */
export type Principal<U> = Authenticated<U> | KeyAuthenticated<U>;

/** What `authenticate` and `signOut` read a session token from. */
export type RequestLike =
	| Request
	| Headers
	| { readonly headers: Headers | HeaderRecord }
	| HeaderRecord;

/** Headers as Node's `IncomingMessage` and most frameworks hold them. */
export type HeaderRecord = {
	readonly [name: string]: string | readonly string[] | undefined;
};
