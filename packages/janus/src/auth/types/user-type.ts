/**
 * The flows every user type has, whatever its configuration: creating,
 * reading, listing, updating, deactivating and deleting its users.
 *
 * Part of what `janus()` hands back; `./index` gathers it.
 */

import type { CursorPage } from '../../pagination/cursor-page';
import type { UserRef, WriteOptions } from './user';

/** What every user type answers. */
export interface UserTypeApi<U, In> {
	/**
	 * Creates a user without signing them in — for an import, an admin screen,
	 * an invitation. Validates the fields, and hashes the password when one is
	 * given.
	 *
	 * `options.id` keeps an id the caller already has — moving users in from
	 * another system, so their `sub` stays what their records are keyed by. It
	 * must be a lowercase UUIDv7 (`USER_INVALID` otherwise) that no user holds
	 * (`LOGIN_TAKEN`, the conflict a taken login raises, otherwise); `user.created`
	 * carries it. Without it the core mints one.
	 *
	 * Rejects with `USER_INVALID`, `PASSWORD_TOO_SHORT`, `LOGIN_TAKEN`, or
	 * `STORE_FAILED`.
	 */
	create(
		input: In & { readonly password?: string; readonly active?: boolean },
		options?: { readonly id?: string },
	): Promise<U>;

	/** The user of this type, or `null` — for a malformed id, an unknown one, or one of another type. */
	find(id: string): Promise<U | null>;

	/**
	 * The users of this type holding these ids, **in the order the ids were
	 * given** — one query when the users store implements `findUsers`, a few
	 * `find`s at a time when it does not. For a list of rows, where one `find`
	 * per row would fill the connection pool.
	 *
	 * An id `find` answers `null` for — malformed, unknown, or another type's —
	 * is **left out**, so the answer may be shorter than `ids`: match by
	 * `user.id`, never by position. A repeated id is answered once, at its
	 * first place. An empty list answers `[]` without reaching the store. Any
	 * length is read, 100 ids per query.
	 *
	 * Rejects with `STORE_FAILED` only: an absence is never an error here.
	 */
	findMany(ids: readonly string[]): Promise<U[]>;

	/** The user of this type, or `NOT_FOUND`. */
	get(id: string): Promise<U>;

	/**
	 * One page of users of this type, in creation order. A cursor this package did not mint is `INVALID_CURSOR`.
	 *
	 * `emailPrefix` keeps the users holding a login that starts with it,
	 * **case-insensitively** (it is normalised like every e-mail, lowercased and
	 * trimmed, before the store sees it) and from an index in every official
	 * store: `list({ emailPrefix: 'Ad' })` finds `ada@example.test`. The prefix
	 * is plain text, never a pattern: `.` and `+` match themselves. Nothing, or
	 * a prefix empty once trimmed, lists every user. A type that signs in
	 * with a username matches on that username too, since both are logins.
	 *
	 * `namePrefix` keeps the users whose **display name** (the schema field
	 * `displayName` names, `name` when absent) starts with it,
	 * case-insensitively and plain text, from an index in every official store:
	 * `list({ namePrefix: 'ada l' })` finds `Ada Lovelace`. Both sides are
	 * folded alike (NFKC, lowercase, runs of white space as one space, the
	 * first 128 characters), and a user with no name never matches. Given with
	 * `emailPrefix`, both must hold. The cursor binds to neither: it is the
	 * last id, so pass the same filters with every page.
	 *
	 * `search` finds users by a fragment typed **anywhere inside** their login
	 * or display name: the text is folded (accents, case, ligatures:
	 * `Élodie`, `elodie` and `ÉLODIE` are one word) and split on white space
	 * into at most 4 words, the ones after them ignored. Each word must occur
	 * inside one of the user's logins or inside the name, and the words are
	 * ANDed, in any order: `list({ search: 'lace ada' })` finds `Ada Lovelace`.
	 * Plain text, never a pattern. It is a scan, not an index range: a
	 * console's search box, not a lookup of every request. Given with
	 * `emailPrefix` or `namePrefix`, all must hold. Nothing, or a text with no
	 * word, lists every user.
	 */
	list(page?: {
		readonly after?: string | null;
		readonly limit?: number;
		readonly emailPrefix?: string;
		readonly namePrefix?: string;
		readonly search?: string;
	}): Promise<CursorPage<U>>;

	/**
	 * How many users of this type there are, exactly: every user, or those
	 * the same `emailPrefix`, `namePrefix` and `search` as {@link list} keeps. A separate read, never part
	 * of a page: a page carries no total, so an application pays for a count
	 * only where it shows one.
	 *
	 * Rejects with `STORE_FAILED` only.
	 */
	count(filter?: {
		readonly emailPrefix?: string;
		readonly namePrefix?: string;
		readonly search?: string;
	}): Promise<number>;

	/**
	 * Changes some fields and keeps the others: the patch is merged over the
	 * stored fields, then **the whole result is validated**. Changing the e-mail
	 * sets `emailVerified` back to `false`, spends the sign-in codes and magic
	 * links issued to the user (phone codes included) **before** the write, and
	 * the pending `changeEmail` links after it: `STORE_FAILED` from the first
	 * leaves the e-mail as it was, from the second it has moved. A sign-up code
	 * or link of an address is not the user's and stays: see
	 * `revokeEmailSignIns`. A user who holds a second factor or a passkey is refused
	 * with `EMAIL_CHANGE_NEEDS_PROOF` when the patch sets a different e-mail;
	 * use `changeEmail`. To move a user to a new address the new address
	 * proved, use `changeEmail`.
	 */
	update(user: UserRef, patch: Partial<In>, options?: WriteOptions): Promise<U>;

	/** Activates or deactivates. An inactive user's sessions stop authenticating. */
	setActive(user: UserRef, active: boolean, options?: WriteOptions): Promise<U>;

	/**
	 * Deletes the user, **with every session and one-time token they had** —
	 * nothing of theirs is kept, the e-mail a token was sent to included.
	 * `true` when this call deleted them; `false` for a malformed id, an
	 * unknown one, or one of another type, which is left untouched.
	 *
	 * With `relations` wired into `janus()`, every tuple naming the user goes
	 * too, last.
	 *
	 * Idempotent: an outage half-way leaves sessions, tokens and tuples that
	 * name somebody who no longer exists, and calling it again deletes them.
	 */
	delete(user: UserRef): Promise<boolean>;
}
