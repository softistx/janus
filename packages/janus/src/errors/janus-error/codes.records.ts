/** What a store and a record read or write refuse, the capabilities a call needs, and a permission check that could not decide. */
export type RecordCode =
	/**
	 * The store could not answer — a refused connection, a timeout, a primary
	 * stepping down, a deserialisation failure, a bug in the adapter.
	 *
	 * **Never a negative answer.** A handler answers 503 and lets the visitor
	 * retry. Mapping this to a 404, to `null` or to `false` turns an outage
	 * into a silent lockout: every user is told they do not exist.
	 * That failure has been measured twice in this organisation, two days
	 * apart, and it is the reason this package's port is specified rather than
	 * merely documented.
	 */
	| 'STORE_FAILED'
	/**
	 * The store answered, and there is no such record.
	 *
	 * Raised by the `get*` calls, never by the `find*` calls — those return
	 * `null`, which is a value the caller decides what to do with.
	 */
	| 'NOT_FOUND'
	/**
	 * The login — an e-mail, a username — is already held by another user of
	 * the same type.
	 *
	 * Raised by the **store's own unique constraint** and surfaced here, never
	 * decided by reading first: two concurrent sign-ups both pass a read, and
	 * only a constraint refuses one of them. Carries `login` and `userType`.
	 * Also by `changeEmail.confirm`, when the new address was taken since the
	 * link was sent: the token is spent, and nothing is written.
	 */
	| 'LOGIN_TAKEN'
	/**
	 * `update` would move the e-mail of a user who holds a second factor
	 * (active or waiting) or a passkey: the new address is unproved, and its
	 * first proof would drop them. **Nothing was written.** Use `changeEmail`,
	 * which proves the new address and keeps the factor. Carries `userId` and
	 * `userType`.
	 */
	| 'EMAIL_CHANGE_NEEDS_PROOF'
	/**
	 * A phone number that needs proving first. **Nothing of the account was
	 * written but what the message says.** `update` would set or move the phone
	 * of a user who holds a second factor (active or waiting) or a passkey; a
	 * factor or a passkey would be enrolled while the user's phone is set and
	 * unproved; or, on a type with an e-mail and a phone, `phoneCode.confirm`
	 * was given a code for an unproved number on an account whose e-mail
	 * somebody already proved — the
	 * number is then detached from that account when the schema lets it go,
	 * and the account is otherwise untouched. Carries `userId` and `userType`.
	 */
	| 'PHONE_CHANGE_NEEDS_PROOF'
	/**
	 * The record changed since it was read: the version it was expected to
	 * hold is no longer the version it holds, and **nothing was written**.
	 * Read it again and retry. Carries `expectedVersion` and `actualVersion`.
	 */
	| 'VERSION_CONFLICT'
	/**
	 * Another pending invitation already holds the same scope and address, so
	 * a write that would make one pending again was refused and **nothing was
	 * written**. Thrown by an invitation store as `StoreConflict('pending')`.
	 */
	| 'INVITATION_PENDING'
	/**
	 * The fields failed the user type's schema. Carries `issues`, whose paths
	 * are the fields' own, so a handler can answer 400 field by field.
	 */
	| 'USER_INVALID'
	/**
	 * The avatar id given to `avatar.set` is not a non-empty string of at most
	 * 512 characters that every store can keep (no NUL, no lone surrogate).
	 * Nothing was read or written. Reports the shape, never the id.
	 */
	| 'AVATAR_ID_INVALID'
	/** A cursor this store did not mint, or one written for another ordering.
	 * Never a silent first page: a caller paging a list would loop for ever. */
	| 'INVALID_CURSOR'
	/**
	 * A cursor a list issued, passed back with another filter or order than
	 * the one it was issued for. Never a page of the other list.
	 */
	| 'CURSOR_FILTER_MISMATCH'
	/**
	 * The wired store does not implement the optional capability this call
	 * needs. Names the method and the slot, so the sentence says which store to
	 * change or which call to stop making.
	 */
	| 'UNSUPPORTED'
	/**
	 * A permission check walked deeper than `maxDepth` relations without an
	 * answer. **Not a refusal**: an evaluation that stopped half-way has not
	 * decided anything, and answering `false` would hide a model that is too
	 * deep behind denials nobody can explain. A cycle in the data is not this —
	 * it is cut, silently. Carries `permission` and `maxDepth`.
	 */
	| 'PERMISSION_DEPTH';
