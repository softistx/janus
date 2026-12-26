import type { Id } from '@softistx/janus';
import type {
	OAuthGrantReadOptions,
	OAuthGrantRecord,
	OAuthGrantSummary,
	OAuthResourceRevocation,
	OAuthResourceSelector,
} from './grants';
import type { OAuthClientId, OAuthGrantId, SecretHash } from './ids';

/** The grants of an OAuth store, and the sweeps that go with revoking or deleting them (declared apart from `OAuthStore`, which extends it). */
export interface OAuthGrantMethods {
	// ─── Grants ───────────────────────────────────────────────────────────

	/**
	 * Stores a grant for its user, client and resource. When one exists, it
	 * keeps that grant's `id` and `createdAt`, sets the scopes and `updatedAt`
	 * from `grant`, clears `revokedAt` (a new consent re-opens it), and
	 * answers what is stored. **The `authorizationDetails` are set from `grant`
	 * as the scopes are, and removed when `grant` has none** (as `bound` is). Atomic: concurrent calls leave one grant.
	 */
	upsertGrant(grant: OAuthGrantRecord): Promise<OAuthGrantRecord>;
	/**
	 * The grant with this id, standing or revoked, or `null`.
	 * `options.markUnreadable`: see `OAuthGrantReadOptions`. A **revoked** grant
	 * whose authorization details cannot be read is answered marked
	 * (`detailsUnreadable: true`) whatever the option, rather than fail: nothing
	 * is used from it.
	 */
	findGrant(
		id: OAuthGrantId,
		options?: OAuthGrantReadOptions,
	): Promise<OAuthGrantSummary | null>;
	/**
	 * The grant of this user, client and resource, or `null`. A store that can
	 * hold unreadable authorization details answers a **revoked** grant
	 * without them rather than fail, so the user can consent again: a revoked
	 * grant passes none on.
	 */
	findUserGrant(
		userId: Id,
		clientId: OAuthClientId,
		resource: string,
	): Promise<OAuthGrantRecord | null>;
	/** One user's grants, standing or revoked, in id order, which is creation order. `[]` for a user without. `options.markUnreadable`: see `OAuthGrantReadOptions`. */
	listUserGrants(
		userId: Id,
		options?: OAuthGrantReadOptions,
	): Promise<readonly OAuthGrantSummary[]>;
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
	 *
	 * **It also spends the grant's approved device authorizations** (stores
	 * with the `device` capability): each approved record that was not handed
	 * over and carries this `grantId` gets `status: 'denied'` (and `consumedAt`
	 * stays null), so a later poll answers `denied` (`access_denied`), which
	 * revokes nothing. A re-consent re-opens the grant under the same id;
	 * without this, an approval given before the revoke would mint under it.
	 * `options.spare` is the `userCodeHash` of one approval to leave alone (the
	 * one being given right now); tokens and the other approvals are still
	 * swept.
	 */
	revokeGrant(
		id: OAuthGrantId,
		at: Date,
		options?: { readonly spare?: SecretHash },
	): Promise<boolean>;
	/**
	 * Revokes every standing grant of a user, with their tokens; answers how
	 * many this call revoked. Like `revokeGrant`, it spends **all** the user's
	 * approved, unconsumed device authorizations (by `userId`, whether or not
	 * a standing grant carries them).
	 */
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
	 * - It also spends the approved, unconsumed device authorizations whose
	 *   `resource` matches, as `revokeGrant` does; `dryRun` spends nothing
	 *   (the counts do not include them).
	 */
	revokeGrantsByResource(
		selector: OAuthResourceSelector,
		at: Date,
		options?: { readonly dryRun?: boolean },
	): Promise<OAuthResourceRevocation>;
	/** Deletes every grant, token, code and device authorization of a user; answers how many grants. What deleting a user calls. */
	deleteUserGrants(userId: Id): Promise<number>;
}
