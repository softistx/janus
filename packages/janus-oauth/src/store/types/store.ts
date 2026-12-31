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

import type { OAuthBoundGrants } from './bound';
import type { OAuthChainRevocation } from './chain-revocation';
import type { OAuthClientCountOptions, OAuthClientRecord } from './clients';
import type { OAuthCodeConsumption, OAuthCodeRecord } from './codes';
import type { OAuthDeviceAuthorizations } from './device';
import type { OAuthGrantMethods } from './grant-methods';
import type { OAuthGrantSummary, OAuthPage, OAuthPageOptions } from './grants';
import type { OAuthClientId, SecretHash } from './ids';
import type { OAuthRefreshReuse } from './refresh-reuse';
import type { OAuthAuthorizationRequestRecord } from './requests';
import type { OAuthSessionGrants } from './session';
import type { OAuthSessionRevocation } from './session-revocation';
import type {
	OAuthAccessTokenRecord,
	OAuthRefreshTokenRecord,
	OAuthRotation,
	OAuthTokenPair,
} from './tokens';
import type { OAuthApprovalUndo } from './undo';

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
 * The bound-grant capability (`listBoundGrants`) is declared in `./bound`, the session one (`listGrantsBySid`) in `./session`,
 * the device-authorization one (four methods, all or none) in `./device`,
 * the undo one (two methods, both or neither) in `./undo`, and the one that
 * ends a session (`sessionRevocation`, two methods, both or neither) in
 * `./session-revocation`, and the count of a spent refresh token's tolerated
 * uses (`claimRefreshReuse`) in `./refresh-reuse`, and the revocation of one
 * chain of tokens (`revokeTokenChain`) in `./chain-revocation`.
 */
export interface OAuthStore
	extends OAuthApprovalUndo,
		OAuthBoundGrants,
		OAuthChainRevocation,
		OAuthDeviceAuthorizations,
		OAuthGrantMethods,
		OAuthSessionGrants,
		OAuthSessionRevocation,
		OAuthRefreshReuse {
	// ─── Clients ───────────────────────────────────────────────────────────

	/** Stores a client, replacing the one with this id. */
	upsertClient(client: OAuthClientRecord): Promise<void>;
	/** The client with this id, or `null`. */
	findClient(id: OAuthClientId): Promise<OAuthClientRecord | null>;
	/**
	 * A raw record delete; `true` when there was one. It closes no grant and no
	 * token: use `OAuthServer.deleteClient`, which sweeps them too.
	 */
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
	 * `rotated`. The pair's `authorizationDetails` are stored as given: the
	 * successor's may be narrower than the spent token's.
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
	 * **Optional capability.** How many clients the store holds (its
	 * partition, for a partitioned store): those whose `source` is
	 * `options.source`, or all of them without. Counted as stored, so a
	 * `metadata` client that lapsed counts until it is deleted. For a quota or
	 * a console's total, in place of paging `listClients`. A `source` that is
	 * neither `'registered'` nor `'metadata'` is refused with a `TypeError`
	 * (`oauthClientCountSource`).
	 */
	countClients?(options?: OAuthClientCountOptions): Promise<number>;
	/**
	 * **Optional capability.** One page of the grants of one client, standing
	 * or revoked, whatever the user, in id order (creation order). An empty
	 * page for a client without. A store that can hold unreadable
	 * authorization details marks such a grant (`OAuthGrantSummary`) rather
	 * than fail the page.
	 */
	listClientGrants?(
		clientId: OAuthClientId,
		options?: OAuthPageOptions,
	): Promise<OAuthPage<OAuthGrantSummary>>;
	/**
	 * **Optional capability.** Revokes, at `at`, every standing grant of a
	 * client **and every standing access and refresh token it opened**, with
	 * the same ordering as `revokeGrant` (grants marked first, then tokens);
	 * answers how many grants this call revoked. Idempotent: a second call
	 * answers `0`, yet still sweeps tokens stored since. Like `revokeGrant`, it
	 * spends **all** the client's approved, unconsumed device authorizations
	 * (by `clientId`).
	 */
	revokeClientGrants?(clientId: OAuthClientId, at: Date): Promise<number>;

	/**
	 * **Optional capability.** Deletes every pending request, code and token
	 * whose expiry is at or before `before`, every client whose `expiresAt`
	 * is, and every session tombstone lapsed by then; answers how many
	 * records. A store with its own expiry
	 * does not implement it. Device authorizations lapse with the rest (a
	 * store with its own expiry may keep a lapsed one a while, so a replay is
	 * still told from an unknown code). Grants stay: they are what a user
	 * allowed.
	 */
	deleteExpiredOAuthRecords?(before: Date): Promise<number>;
}
