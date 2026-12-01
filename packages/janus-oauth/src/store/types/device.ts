import type { Id } from '@softistx/janus';
import type { OAuthAuthorizationDetail } from '../../server/authorization-details/types';
import type { OAuthClientId, OAuthGrantId, SecretHash } from './ids';
import type { OAuthOpenIdFields } from './openid';

/**
 * A device authorization (RFC 8628), as a store holds it: a pending request
 * from a client with no browser, waiting for a user to approve it on another
 * device. **Neither code is stored**: the record holds `sha256(deviceCode)`
 * and `sha256(userCode)` (the user code normalised first), like every other
 * secret of the port.
 */
export interface OAuthDeviceAuthorizationRecord extends OAuthOpenIdFields {
	/** The key: `sha256(device_code)`. */
	readonly deviceCodeHash: SecretHash;
	/** Unique: `sha256` of the normalised user code the user types. */
	readonly userCodeHash: SecretHash;
	readonly clientId: OAuthClientId;
	readonly resource: string;
	/** What was asked for; an approval may narrow it (`decideDeviceAuthorization`). */
	readonly scopes: readonly string[];
	/** The polling interval the client must respect; `slow_down` raises it by 5 s each time. */
	readonly intervalMs: number;
	/** The last poll that counted, or `null` before the first. */
	readonly lastPolledAt: Date | null;
	readonly status: 'pending' | 'approved' | 'denied';
	/** Set by an approval. */
	readonly userId?: Id;
	/** Set by an approval: the grant the tokens will be minted under. */
	readonly grantId?: OAuthGrantId;
	readonly createdAt: Date;
	readonly expiresAt: Date;
	/** When the approved record was handed to the client; `null` until then. Set by `pollDeviceAuthorization`, never by the caller. */
	readonly consumedAt: Date | null;
	/**
	 * The RFC 9396 authorization details asked for; an approval may narrow them (`decideDeviceAuthorization`), stored and answered verbatim (deep-copied). Absent means none, never `null` or `[]`.
	 */
	readonly authorizationDetails?: readonly OAuthAuthorizationDetail[];
}

/** What a user decided about a device authorization. */
export type OAuthDeviceDecision =
	| ({
			readonly status: 'approved';
			readonly userId: Id;
			readonly grantId: OAuthGrantId;
			/** The scopes approved, possibly fewer than were asked. */
			readonly scopes: readonly string[];
			/** The authorization details approved, possibly fewer than were asked. Stored as given: absent leaves the record with none. */
			readonly authorizationDetails?: readonly OAuthAuthorizationDetail[];
	  } & Pick<OAuthOpenIdFields, 'authTime' | 'amr' | 'acr' | 'sid'>)
	| { readonly status: 'denied' };

/** Who is polling: the poll answers `absent` for a record that is not this client's (or this resource's). */
export interface OAuthDevicePollExpectation {
	readonly clientId: string;
	/** `null` when the request named no resource. */
	readonly resource: string | null;
}

/** What `pollDeviceAuthorization` answers. */
export type OAuthDevicePoll =
	/** Still waiting for the user. */
	| { readonly status: 'pending' }
	/** Polled before `intervalMs` had passed: the interval is now `intervalMs`, raised and stored. */
	| { readonly status: 'slow_down'; readonly intervalMs: number }
	/** Approved, answered **exactly once**: the record as it was stored, before `consumedAt` was set. */
	| {
			readonly status: 'approved';
			readonly authorization: OAuthDeviceAuthorizationRecord;
	  }
	| { readonly status: 'denied' }
	/** Lapsed, and never handed over. */
	| { readonly status: 'expired' }
	/** Already handed over: a replay. The record is answered so the server can revoke `grantId`. A record spent by a revoke is `denied`, not this. */
	| {
			readonly status: 'replayed';
			readonly authorization: OAuthDeviceAuthorizationRecord;
	  }
	/**
	 * No such device code. A status rather than `null`: the port's
	 * `null` means "nothing found" for a lookup, but a poll answers a verdict
	 * for every device code, absence included, so the server maps all seven
	 * outcomes in one `switch` with no `null` branch to forget.
	 */
	| { readonly status: 'absent' };

/** The store's optional device-authorization capability, part of `OAuthStore`. */
export interface OAuthDeviceAuthorizations {
	/**
	 * **Optional capability, `device`: all four methods or none** (a store
	 * with some is refused by `assertOAuthStore` with a `TypeError` naming
	 * the missing one). A store without it is never handed a device
	 * authorization: the server refuses to start with `deviceAuthorization`
	 * set.
	 *
	 * Stores a pending authorization. `true` when stored; **`false`, writing
	 * nothing, when a record already holds this `userCodeHash` or this
	 * `deviceCodeHash`** (even a lapsed one the store still keeps), so the
	 * server draws another user code. A failure throws.
	 *
	 * **The server always inserts a record with `status: 'pending'`,
	 * `consumedAt: null` and `lastPolledAt: null`**: a store stores what it
	 * is given and need not validate those three.
	 */
	insertDeviceAuthorization?(
		authorization: OAuthDeviceAuthorizationRecord,
	): Promise<boolean>;
	/**
	 * The authorization with this `userCodeHash`, verbatim, whatever its
	 * status or expiry, or `null`. For the verification page; the server
	 * decides what a lapsed or decided one means.
	 */
	findDeviceAuthorization?(
		userCodeHash: SecretHash,
	): Promise<OAuthDeviceAuthorizationRecord | null>;
	/**
	 * Records the user's decision. **Atomic**: when the record exists, is
	 * `pending` and has not lapsed at `now` (`expiresAt > now`), it sets the
	 * decision (`status`, and for an approval `userId`, `grantId`, `scopes`
	 * and the OpenID fields) and answers the record as it is now. **The store
	 * stores the `scopes` it is given**: the server checks they are a subset of
	 * the scopes the record asked for (`approveDevice` refuses `invalid_scope`
	 * otherwise), and the store never compares them. In every other
	 * case it writes nothing and answers `null`. Of concurrent calls, exactly one
	 * answers the record.
	 */
	decideDeviceAuthorization?(
		userCodeHash: SecretHash,
		decision: OAuthDeviceDecision,
		now: Date,
	): Promise<OAuthDeviceAuthorizationRecord | null>;
	/**
	 * One poll of the token endpoint, **atomic** and decided in the store with
	 * the `now` the server passes. In this order:
	 *
	 * 0. a record whose `clientId` differs from `expect.clientId`, or, when
	 *    `expect.resource` is not `null`, whose `resource` differs from it:
	 *    **`absent`, writing nothing** (not `lastPolledAt`, not `intervalMs`),
	 *    so a foreign client can neither consume nor slow down an approval;
	 * 1. no record: `absent`;
	 * 2. already handed over (`consumedAt` set), even lapsed since, **for as
	 *    long as the store keeps the record** (a store with its own expiry
	 *    answers `absent` once it dropped it): `replayed`. A record spent by
	 *    `revokeGrant`, `revokeUserGrants`, `revokeClientGrants` or
	 *    `revokeGrantsByResource` is **not** handed over: it is `denied` (step
	 *    4), so a poll on it revokes nothing;
	 * 3. `expiresAt <= now`: `expired`;
	 * 4. `denied`: `denied`;
	 * 5. polled before `lastPolledAt + intervalMs`: `slow_down`, which **adds
	 *    5 s to `intervalMs` (`OAUTH_DEVICE_SLOW_DOWN_MS`) and stores it**,
	 *    and stamps `lastPolledAt = now`;
	 * 6. otherwise it stamps `lastPolledAt = now` and answers `pending`, or,
	 *    for an `approved` record, sets `consumedAt = now` and answers
	 *    `approved`. Of concurrent polls, **exactly one answers `approved`**.
	 */
	pollDeviceAuthorization?(
		deviceCodeHash: SecretHash,
		now: Date,
		expect: OAuthDevicePollExpectation,
	): Promise<OAuthDevicePoll>;
}
