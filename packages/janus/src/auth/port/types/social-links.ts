/**
 * Linked social accounts: a link's record, and the store that holds them.
 *
 * Part of the store port; the rules every implementation keeps are in
 * `./index`. **An optional slot of `JanusStores`** (`stores.socialLinks`):
 * only an application that configures social sign-in needs it, and `janus()`
 * refuses to start when a user type has `social` and the slot is absent.
 */

import type { Id } from '../../../ids/id';

/**
 * One external account linked to one user.
 *
 * `(provider, accountId)` is the key: the provider's own, stable identifier of
 * the account, written verbatim and compared byte for byte — **case-sensitive**,
 * never normalised. `email` is what the provider reported when the link was
 * made, kept for display; it is not an identifier and may be `null`.
 */
export interface SocialLinkRecord {
	/** The application's name for the provider (`'google'`). */
	readonly provider: string;
	/** The provider's identifier of the account: its `sub`, a numeric id. */
	readonly accountId: string;
	readonly userId: Id;
	/** The e-mail the provider reported at link time, or `null`. */
	readonly email: string | null;
	readonly createdAt: Date;
}

/**
 * Social links. Every method is atomic on its own, and `null`, `false`, `0`
 * and `[]` are answers: only a failure throws (`StoreFailure`).
 */
export interface SocialLinkStore {
	/**
	 * Stores a link **if the pair `(provider, accountId)` is not linked yet**,
	 * and answers the record the store holds for that pair: this one when it
	 * was written, the holder's when another user (or this one, earlier) got
	 * there first — in which case nothing is written.
	 *
	 * **One atomic insert-if-absent on a unique key, never a read followed by a
	 * write**: twenty concurrent calls for one pair leave one stored record and
	 * all answer it. The core compares the answer's `userId` with its own to
	 * learn whether it won.
	 */
	insertSocialLink(record: SocialLinkRecord): Promise<SocialLinkRecord>;

	/** The link of this pair, verbatim, or `null`. */
	findSocialLink(
		provider: string,
		accountId: string,
	): Promise<SocialLinkRecord | null>;

	/**
	 * One user's links, in no promised order. A user without links has an empty
	 * list, never `null`.
	 */
	listUserSocialLinks(userId: Id): Promise<readonly SocialLinkRecord[]>;

	/**
	 * Deletes the link of this pair **if it belongs to `userId`**: one
	 * conditional delete. `true` when this call deleted it; `false` when there
	 * is none, or it belongs to another user — which is left untouched.
	 */
	deleteSocialLink(
		userId: Id,
		provider: string,
		accountId: string,
	): Promise<boolean>;

	/**
	 * **Optional.** How many links go through one provider, in the partition
	 * the store is bound to: `0` for none. What `auth.social.countLinks`
	 * calls; an application uses it to refuse deleting a provider users still
	 * sign in through. A store that omits it still compiles, and that call
	 * then throws.
	 */
	countSocialLinks?(provider: string): Promise<number>;

	/**
	 * Deletes every link of one user and answers how many. `0` is an answer,
	 * not a failure. What deleting a user calls.
	 */
	deleteUserSocialLinks(userId: Id): Promise<number>;
}
