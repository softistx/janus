import type { Id } from '../../../../ids/id';

/** An invitation's id: a UUIDv7 minted by the core. */
export type InvitationId = string;

/** Where an invitation stands. `accepted` and `revoked` are final, except a released claim. */
export type InvitationStatus = 'pending' | 'accepted' | 'revoked';

/**
 * An invitation, as a store holds it.
 *
 * **The code is never stored.** The core mints 32 random bytes, hands the
 * store `sha256(code)` as `codeHash`, and gives the plain code to the
 * application once, to put in the e-mail.
 */
export interface InvitationRecord {
	readonly id: InvitationId;
	/** The organization (or any grouping) the invitation is into. Opaque to the store. */
	readonly scope: string;
	/** The invited address, **already normalised by the core**; stored as given. */
	readonly email: string;
	/** The name the inviter gave the invitee. */
	readonly name: string;
	/** The role the invitee takes on accepting. Opaque to the store. */
	readonly role: string;
	/** The language of the invitation e-mail, or `null` for the instance's default. */
	readonly locale: string | null;
	/**
	 * An opaque reference to the application's own record (a person row, say),
	 * 1 to 100 characters, or `null`. **Fixed at insertion**: not patchable,
	 * kept by `resend` and `revoke`. Absent on a record stored before the field
	 * existed, which reads as `null`. An adapter indexes it with the scope
	 * ({@link InvitationPageRequest.ref}).
	 */
	readonly ref?: string | null;
	/**
	 * The user type the invitation is for (a key of `invitations.type`), or
	 * `null`. **Fixed at insertion**: not patchable, kept by `resend` and
	 * `revoke`. **A store keeps it as given, `null` included**: the core reads a
	 * record without one (stored before the field existed) as the first type
	 * listed, and refuses to issue when several types are configured and the
	 * store does not return what it was given.
	 */
	readonly type?: string | null;
	/**
	 * What finds the invitation by its code. For an issued invitation, `sha256`
	 * of the code, hex. For one imported with `importHistory`, `import:` and 64
	 * hex digits, which no code hashes to. **Kept verbatim, whatever it holds,
	 * and unique across the store**: an adapter indexes it uniquely, which is
	 * what makes {@link InvitationStore.findInvitationByCodeHash} answer one
	 * record, and what lets `importHistory` find a record it imported before.
	 */
	readonly codeHash: string;
	/** Who sent it, or `null` when the system did (`issue({ invitedBy: null })`). */
	readonly invitedBy: Id | null;
	readonly status: InvitationStatus;
	/**
	 * `0` at insertion, and one more on every accepted write. What
	 * {@link InvitationStore.updateInvitation}'s `ifVersion` is compared against.
	 */
	readonly version: number;
	readonly createdAt: Date;
	readonly updatedAt: Date;
	readonly expiresAt: Date;
	/** Who accepted it; `null` until then. */
	readonly acceptedBy: Id | null;
	readonly acceptedAt: Date | null;
	readonly revokedAt: Date | null;
	/**
	 * **Optional, additive.** Who revoked it (the application's own user id,
	 * opaque to the store), or `null`. Absent on a record stored before the
	 * field existed, which reads as `null`.
	 */
	readonly revokedBy?: string | null;
	/**
	 * **Optional, additive.** Who sent it again last, or `null` when the last
	 * resend named nobody. Absent on a record stored before the field existed,
	 * which reads as `null`.
	 */
	readonly resentBy?: string | null;
}

/**
 * What one {@link InvitationStore.updateInvitation} changes. A field the
 * patch does not name is left as it is; one it names is replaced whole.
 * `updatedAt` is required and comes from the core's clock.
 *
 * `id`, `scope`, `email`, `invitedBy`, `version` and `createdAt` are not
 * patchable. A key present with the value `undefined` is absent.
 */
export interface InvitationPatch {
	readonly updatedAt: Date;
	readonly status?: InvitationStatus;
	readonly codeHash?: string;
	readonly expiresAt?: Date;
	readonly name?: string;
	readonly role?: string;
	readonly locale?: string | null;
	readonly acceptedBy?: Id | null;
	readonly acceptedAt?: Date | null;
	readonly revokedAt?: Date | null;
	readonly revokedBy?: string | null;
	readonly resentBy?: string | null;
}
