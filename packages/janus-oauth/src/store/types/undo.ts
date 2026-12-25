/** Undoing what one approval gave to a grant: the store's optional capability. */

import type { Id } from '@softistx/janus';
import type { OAuthAuthorizationDetail } from '../../server/authorization-details/types';
import type { OAuthBound } from './grants';
import type { OAuthGrantId, SecretHash } from './ids';

/** The record one approval left to be spent, by its hash: an authorization code, or a device authorization. */
export type OAuthApprovalRef =
	| { readonly codeHash: SecretHash; readonly deviceCodeHash?: never }
	| { readonly deviceCodeHash: SecretHash; readonly codeHash?: never };

/**
 * What `withdrawApproval` did: `withdrawn` when the approval can be spent no
 * more, `spent` when it was consumed already, `absent` when the store holds no
 * such approval of that grant.
 */
export type OAuthApprovalWithdrawal = 'withdrawn' | 'spent' | 'absent';

/** The part of a grant a consent sets. An absent member means the grant has none. */
export interface OAuthGrantState {
	/** As the grant holds them, in its order. */
	readonly scopes: readonly string[];
	readonly updatedAt: Date;
	readonly bound?: OAuthBound;
	readonly authorizationDetails?: readonly OAuthAuthorizationDetail[];
}

/** The standing grant a `restoreGrant` call may write: its id, its user and its whole state. */
export interface OAuthGrantMatch extends OAuthGrantState {
	readonly id: OAuthGrantId;
	readonly userId: Id;
}

/** The store's optional `undo` capability, part of `OAuthStore`: both methods or neither. */
export interface OAuthApprovalUndo {
	/**
	 * **Optional capability, `undo`, with `restoreGrant`.** Closes the approval
	 * `by` names, when it is one of the grant `grantId`: an unconsumed code is
	 * deleted, an approved and unconsumed device authorization becomes
	 * `denied` (`withdrawn`; one already `denied` answers `withdrawn` too). A
	 * consumed one, or a device authorization still `pending`, answers `spent` and
	 * is left as it is. `absent` only when there is no such record of that
	 * grant: a record found and not withdrawn is never `absent`.
	 * **Atomic** against `consumeOAuthCode` and `pollDeviceAuthorization`: an
	 * approval is never both `withdrawn` and consumed.
	 */
	withdrawApproval?(
		by: OAuthApprovalRef,
		grantId: OAuthGrantId,
		at: Date,
	): Promise<OAuthApprovalWithdrawal>;
	/**
	 * **Optional capability, `undo`, with `withdrawApproval`.** **One
	 * conditional write.** When the grant `left.id` belongs to `left.userId`,
	 * stands, and holds exactly `left`'s `scopes`, `updatedAt`, `bound` and
	 * `authorizationDetails` (an absent one must be absent), it writes
	 * `previous` in their place (removing a member `previous` has not), or,
	 * when `previous` is `null`, sets `revokedAt` to `at` (the tokens are
	 * `revokeGrant`'s to close). `true` when it wrote, else `false`, and
	 * nothing changed. Details compare as their canonical JSON, the list in
	 * order. A consent over a standing grant writes its new state through this
	 * too, as `previous`.
	 */
	restoreGrant?(
		left: OAuthGrantMatch,
		previous: OAuthGrantState | null,
		at: Date,
	): Promise<boolean>;
}
