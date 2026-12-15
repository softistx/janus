/**
 * Passkeys (WebAuthn credentials): a credential's record, and the store that
 * holds them.
 *
 * Part of the store port; the rules every implementation keeps are in
 * `./index`. **An optional slot of `JanusStores`** (`stores.passkeys`): only
 * an application that enables passkeys needs it.
 */

import type { Id } from '../../../ids/id';

/**
 * One WebAuthn credential registered by one user.
 *
 * `credentialId` is the key: the authenticator's identifier, base64url,
 * written verbatim and compared byte for byte — **case-sensitive**, never
 * normalised. `publicKey` is the COSE key, base64url, and must round-trip
 * byte for byte: a re-encoded key no longer verifies a signature.
 */
export interface PasskeyRecord {
	/** The authenticator's credential id, base64url. The unique key. */
	readonly credentialId: string;
	readonly userId: Id;
	/** The credential's public key, COSE-encoded, base64url. */
	readonly publicKey: string;
	/**
	 * The relying party id the credential was registered under. **Absent means
	 * the instance's `passkeys.rpId`**: a record without it behaves as every
	 * record did before this field. A value other than the instance's is a
	 * *legacy* credential (an import from another instance), accepted for an
	 * assertion only while `passkeys.legacyRpIds` lists that exact `rpId`; once
	 * no entry lists it, the credential is refused. Stores write it verbatim.
	 */
	readonly rpId?: string;
	/**
	 * The WebAuthn user handle the credential was created with, base64url, as
	 * an assertion carries it. **Absent means the handle janus derives from
	 * `userId`** (`base64url(utf8(userId))`). An imported credential keeps the
	 * handle its authenticator holds (the previous instance's user id), which
	 * differs from the new `userId`. Stores write it verbatim.
	 */
	readonly userHandle?: string;
	/** The signature counter last accepted. `0` for an authenticator without one. */
	readonly counter: number;
	/** The transports the authenticator reported at registration (`'usb'`, `'internal'`). */
	readonly transports: readonly string[];
	/** The authenticator model's AAGUID, kept for display. */
	readonly aaguid: string;
	/** Whether the credential may be synced (the BE flag). */
	readonly backupEligible: boolean;
	/** Whether it is currently synced (the BS flag). */
	readonly backedUp: boolean;
	/** The name the user gave it. */
	readonly name: string;
	readonly createdAt: Date;
	/** When it last signed in, or `null` if it never has. */
	readonly lastUsedAt: Date | null;
}

/** What a successful use changes on a passkey. */
export interface PasskeyUse {
	readonly counter: number;
	readonly backedUp: boolean;
	readonly lastUsedAt: Date;
}

/**
 * Passkeys. Every method is atomic on its own, and `null`, `false`, `0` and
 * `[]` are answers: only a failure throws (`StoreFailure`).
 */
export interface PasskeyStore {
	/**
	 * Stores a passkey **if its `credentialId` is not held yet**, and answers
	 * the record the store holds for it: this one when it was written, the
	 * holder's when another got there first — in which case nothing is written.
	 *
	 * **One atomic insert-if-absent on a unique key, never a read followed by a
	 * write.** The core compares the answer's `userId` with its own to learn
	 * whether it won.
	 */
	insertPasskey(record: PasskeyRecord): Promise<PasskeyRecord>;

	/** The passkey of this credential id, verbatim, or `null`. */
	findPasskey(credentialId: string): Promise<PasskeyRecord | null>;

	/**
	 * One user's passkeys, in no promised order. A user without passkeys has an
	 * empty list, never `null`.
	 */
	listUserPasskeys(userId: Id): Promise<readonly PasskeyRecord[]>;

	/**
	 * Records one use of a passkey **if it belongs to `userId` and its stored
	 * counter is still `ifCounter`**: one conditional write that sets
	 * `counter`, `backedUp` and `lastUsedAt`, and answers the updated record.
	 * `null` when there is no such passkey, it belongs to another user, or its
	 * counter is no longer `ifCounter` — nothing is written then. Two
	 * concurrent uses that read the same counter cannot both pass.
	 */
	recordPasskeyUse(
		userId: Id,
		credentialId: string,
		use: PasskeyUse,
		ifCounter: number,
	): Promise<PasskeyRecord | null>;

	/**
	 * Renames a passkey **if it belongs to `userId`**. `true` when it was
	 * renamed; `false` when there is none, or it belongs to another user.
	 */
	renamePasskey(
		userId: Id,
		credentialId: string,
		name: string,
	): Promise<boolean>;

	/**
	 * Deletes a passkey **if it belongs to `userId`**: one conditional delete.
	 * `true` when this call deleted it; `false` when there is none, or it
	 * belongs to another user — which is left untouched.
	 */
	deletePasskey(userId: Id, credentialId: string): Promise<boolean>;

	/**
	 * Deletes every passkey of one user and answers how many. `0` is an
	 * answer, not a failure. What deleting a user calls.
	 */
	deleteUserPasskeys(userId: Id): Promise<number>;
}
