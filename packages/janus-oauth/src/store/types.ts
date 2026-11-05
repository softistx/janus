/**
 * The OAuth store port: the records an authorization server keeps, and the
 * port a database implements for them.
 *
 * **A port of its own, not a slot of `JanusStores`**: OAuth is an add-on, and
 * `@softistx/janus` does not know it. The rules every implementation keeps are
 * `OAuthStore`'s, below.
 *
 * **No secret is ever stored.** A code, an access token and a refresh token
 * are random strings the server hands out once; a record holds
 * `sha256(secret)` as hex (`hashOAuthSecret`), and the lookups take the hash.
 * A dump of the store cannot be replayed.
 */

import type { Id } from '@softistx/janus';

/** A client's identifier: a `client_id`, or the HTTPS URL of its metadata document. */
export type OAuthClientId = string;

/** A grant's id: a UUIDv7 minted by the server. */
export type OAuthGrantId = string;

/** `sha256` of a secret, hex: what a store holds and looks up by. */
export type SecretHash = string;

/** How a client came to be known: registered by itself, or read from its metadata document. */
export type OAuthClientSource = 'registered' | 'metadata';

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
}

/**
 * An authorization request waiting for the user's decision: validated at
 * `/authorize`, resumed by the consuming application's consent screen.
 */
export interface OAuthAuthorizationRequestRecord {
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
}

/** An authorization code, as a store holds it: single use, bound to its request. */
export interface OAuthCodeRecord {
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
}

/**
 * What a user allowed: one client, for one protected resource, with a set of
 * scopes. **One per user x client x resource.**
 */
export interface OAuthGrantRecord {
	readonly id: OAuthGrantId;
	readonly userId: Id;
	readonly clientId: OAuthClientId;
	readonly resource: string;
	/** A set: no duplicate, sorted. */
	readonly scopes: readonly string[];
	readonly createdAt: Date;
	/** When the scopes were last set by a consent. */
	readonly updatedAt: Date;
	/** `null` while the grant stands. */
	readonly revokedAt: Date | null;
}

/** An access token, as a store holds it. */
export interface OAuthAccessTokenRecord {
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
}

/** A refresh token, as a store holds it: used once, then replaced by its successor. */
export interface OAuthRefreshTokenRecord {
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

/**
 * The store of an OAuth authorization server. The rules, checked by
 * `@softistx/janus-oauth/conformance`:
 *
 * 1. **An absence is `null`, `false`, `0` or `[]`. A failure throws** —
 *    `StoreFailure` from `@softistx/janus`, with `cause`, by preference. Never
 *    `catch { return null }`: a store that answers "no such token" for an
 *    outage refuses every client without a word.
 * 2. Each method is **atomic** on its own. Above all, two concurrent
 *    `consumeOAuthCode` calls on one code answer `consumed` once, and two
 *    `rotateRefreshToken` calls on one token answer `rotated` once.
 * 3. **Reads answer a present record verbatim**, lapsed or revoked: expiry
 *    and revocation are the server's decision. A store never changes a record
 *    it answers, except what `consumeOAuthCode` and `rotateRefreshToken`
 *    write. A store with its own expiry (a TTL index) may answer `null` for a
 *    record that lapsed. Two exceptions, which the server's reuse detection
 *    needs: a **spent code** (`replayed`) and a **rotated refresh token**
 *    (`reused`) are answered after their expiry too, for as long as the store
 *    keeps them.
 * 4. **Bytes round-trip**: strings exactly as written, dates to the
 *    millisecond, lists in order.
 * 5. **Time is passed in.** A store never reads a clock of its own.
 */
export interface OAuthStore {
	// ─── Clients ───────────────────────────────────────────────────────────

	/** Stores a client, replacing the one with this id. */
	upsertClient(client: OAuthClientRecord): Promise<void>;
	/** The client with this id, or `null`. */
	findClient(id: OAuthClientId): Promise<OAuthClientRecord | null>;
	/** Deletes a client; `true` when there was one. Its grants are the server's to revoke. */
	deleteClient(id: OAuthClientId): Promise<boolean>;

	// ─── Pending authorization requests ───────────────────────────────────

	/** Stores a request. Idempotent under retry: when one with this id exists, it writes nothing. */
	insertAuthorizationRequest(
		request: OAuthAuthorizationRequestRecord,
	): Promise<void>;
	/** The request with this id, verbatim, or `null`. For rendering the consent screen. */
	findAuthorizationRequest(
		id: string,
	): Promise<OAuthAuthorizationRequestRecord | null>;
	/**
	 * Takes the request out: the record when it exists and has not lapsed at
	 * `now` (`expiresAt > now`), else `null`. **Atomic**: of concurrent calls,
	 * one answers the record, so a double-submitted consent decides once.
	 */
	consumeAuthorizationRequest(
		id: string,
		now: Date,
	): Promise<OAuthAuthorizationRequestRecord | null>;

	// ─── Authorization codes ──────────────────────────────────────────────

	/** Stores a code. Idempotent under retry: when one with this hash exists, it writes nothing. */
	insertOAuthCode(code: OAuthCodeRecord): Promise<void>;
	/**
	 * Spends a code. `consumed` the first time, when `expiresAt > now`, with
	 * the record as it was stored; `replayed` for a code already spent, even
	 * one since lapsed; `absent` for a hash no code has, or a code that
	 * lapsed unspent. **Atomic**: of concurrent calls, exactly one answers
	 * `consumed`.
	 */
	consumeOAuthCode(
		codeHash: SecretHash,
		now: Date,
	): Promise<OAuthCodeConsumption>;

	// ─── Grants ───────────────────────────────────────────────────────────

	/**
	 * Stores a grant for its user, client and resource. When one exists, it
	 * keeps that grant's `id` and `createdAt`, sets the scopes and `updatedAt`
	 * from `grant`, clears `revokedAt` (a new consent re-opens it), and
	 * answers what is stored. Atomic: concurrent calls leave one grant.
	 */
	upsertGrant(grant: OAuthGrantRecord): Promise<OAuthGrantRecord>;
	/** The grant with this id, standing or revoked, or `null`. */
	findGrant(id: OAuthGrantId): Promise<OAuthGrantRecord | null>;
	/** The grant of this user, client and resource, or `null`. */
	findUserGrant(
		userId: Id,
		clientId: OAuthClientId,
		resource: string,
	): Promise<OAuthGrantRecord | null>;
	/** One user's grants, standing or revoked, in id order, which is creation order. `[]` for a user without. */
	listUserGrants(userId: Id): Promise<readonly OAuthGrantRecord[]>;
	/**
	 * Revokes one grant **and every access and refresh token it opened**, at
	 * `at`. `true` when the grant exists, revoked by this call or already; a
	 * grant already revoked keeps its first `revokedAt`, but **still revokes
	 * the tokens stored since** (a rotation that raced the first revoke): a
	 * second call is how the server closes that window.
	 *
	 * **Ordering.** Mark the grant revoked first and make that visible to
	 * `findGrant` **before** sweeping its tokens; never mark and sweep in one
	 * transaction or one unordered batch. Reads see the latest acknowledged
	 * write. Why: `exchangeCode` and `exchangeRefreshToken` store a pair, then
	 * re-read the grant; a pair stored after the sweep sees the mark and the
	 * server revokes again, but a mark that is not yet readable would let that
	 * re-check pass and leave the new pair alive.
	 */
	revokeGrant(id: OAuthGrantId, at: Date): Promise<boolean>;
	/** Revokes every standing grant of a user, with their tokens; answers how many this call revoked. */
	revokeUserGrants(userId: Id, at: Date): Promise<number>;
	/** Deletes every grant, token and code of a user; answers how many grants. What deleting a user calls. */
	deleteUserGrants(userId: Id): Promise<number>;

	// ─── Tokens ───────────────────────────────────────────────────────────

	/** Stores an access token. Idempotent under retry. */
	insertAccessToken(token: OAuthAccessTokenRecord): Promise<void>;
	/** The access token with this hash, verbatim, or `null`. */
	findAccessToken(
		tokenHash: SecretHash,
	): Promise<OAuthAccessTokenRecord | null>;
	/** Revokes one access token: `true` when it exists, revoked by this call or already. */
	revokeAccessToken(tokenHash: SecretHash, at: Date): Promise<boolean>;

	/** Stores a refresh token. Idempotent under retry. */
	insertRefreshToken(token: OAuthRefreshTokenRecord): Promise<void>;
	/** The refresh token with this hash, verbatim, or `null`. */
	findRefreshToken(
		tokenHash: SecretHash,
	): Promise<OAuthRefreshTokenRecord | null>;
	/** Revokes one refresh token: `true` when it exists, revoked by this call or already. */
	revokeRefreshToken(tokenHash: SecretHash, at: Date): Promise<boolean>;
	/**
	 * Exchanges a refresh token for a new pair, **all or nothing**. When
	 * `currentHash` names a token that stands (not rotated, not revoked, with
	 * `expiresAt > now`), it sets that token's `rotatedAt` to `now`, stores
	 * `next.accessToken` and `next.refreshToken`, and answers `rotated` with
	 * the token as it was. A token already rotated answers `reused`; one
	 * missing, revoked or lapsed answers `absent`; neither writes anything.
	 * **Atomic**: of concurrent calls on one token, exactly one answers
	 * `rotated`.
	 */
	rotateRefreshToken(
		currentHash: SecretHash,
		next: OAuthTokenPair,
		now: Date,
	): Promise<OAuthRotation>;

	/**
	 * **Optional capability.** Deletes every pending request, code and token
	 * whose expiry is at or before `before`, and every client whose
	 * `expiresAt` is; answers how many records. A store with its own expiry
	 * does not implement it. Grants stay: they are what a user allowed.
	 */
	deleteExpiredOAuthRecords?(before: Date): Promise<number>;
}
