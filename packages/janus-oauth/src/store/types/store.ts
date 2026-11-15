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
import type { OAuthBoundGrants } from './bound';
import type { OAuthClientRecord } from './clients';
import type { OAuthCodeConsumption, OAuthCodeRecord } from './codes';
import type { OAuthDeviceAuthorizations } from './device';
import type {
	OAuthGrantRecord,
	OAuthPage,
	OAuthPageOptions,
	OAuthResourceRevocation,
	OAuthResourceSelector,
} from './grants';
import type { OAuthClientId, OAuthGrantId, SecretHash } from './ids';
import type { OAuthAuthorizationRequestRecord } from './requests';
import type {
	OAuthAccessTokenRecord,
	OAuthRefreshTokenRecord,
	OAuthRotation,
	OAuthTokenPair,
} from './tokens';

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
 *
 * The bound-grant capability (`listBoundGrants`) is declared in `./bound`, and
 * the device-authorization one (four methods, all or none) in `./device`.
 */
export interface OAuthStore
	extends OAuthBoundGrants,
		OAuthDeviceAuthorizations {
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
	/**
	 * Revokes, at `at`, every standing grant **and every standing access and
	 * refresh token** whose `resource` matches `selector` (`{ equals }` or
	 * `{ differs }`), whatever the user or client. For a change of the
	 * resource URL: `{ equals: old }` closes everything minted for that URL.
	 * `{ differs: current }` revokes every resource **but** one, so it is for a
	 * server that serves a single resource; a server with several resources
	 * calls `{ equals: old }` once per old URL. Answers how many records of
	 * each kind this call revoked.
	 *
	 * - **`dryRun: true` writes nothing** and answers the counts a real call
	 *   would revoke now.
	 * - **Idempotent**: records already revoked keep their first `revokedAt`
	 *   and are not counted, so a second call answers zeros and changes
	 *   nothing.
	 * - Tokens are matched by their own `resource`, so one stored under a
	 *   grant that was revoked earlier is still closed.
	 * - Same **ordering** as `revokeGrant`: grants are marked first, then
	 *   tokens are swept.
	 */
	revokeGrantsByResource(
		selector: OAuthResourceSelector,
		at: Date,
		options?: { readonly dryRun?: boolean },
	): Promise<OAuthResourceRevocation>;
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
	 * **Optional capability, with the two below** (an admin console needs
	 * them; the authorization flow does not). One page of clients in id
	 * order. `nextCursor` is `null` after the last page. A `limit` that is
	 * not a positive integer is refused with a `TypeError`.
	 */
	listClients?(
		options?: OAuthPageOptions,
	): Promise<OAuthPage<OAuthClientRecord>>;
	/**
	 * **Optional capability.** One page of the grants of one client, standing
	 * or revoked, whatever the user, in id order (creation order). An empty
	 * page for a client without.
	 */
	listClientGrants?(
		clientId: OAuthClientId,
		options?: OAuthPageOptions,
	): Promise<OAuthPage<OAuthGrantRecord>>;
	/**
	 * **Optional capability.** Revokes, at `at`, every standing grant of a
	 * client **and every standing access and refresh token it opened**, with
	 * the same ordering as `revokeGrant` (grants marked first, then tokens);
	 * answers how many grants this call revoked. Idempotent: a second call
	 * answers `0`, yet still sweeps tokens stored since.
	 */
	revokeClientGrants?(clientId: OAuthClientId, at: Date): Promise<number>;

	/**
	 * **Optional capability.** Deletes every pending request, code and token
	 * whose expiry is at or before `before`, and every client whose
	 * `expiresAt` is; answers how many records. A store with its own expiry
	 * does not implement it. Grants stay: they are what a user allowed.
	 */
	deleteExpiredOAuthRecords?(before: Date): Promise<number>;
}
