/** The public shapes of `copyCredentials`. */

/** One side of a copy: an instance and a user of it. */
export interface CopyCredentialsSide {
	/** What `janus()` answered. */
	readonly auth: object;
	/** The user, or any `{ id }`. */
	readonly user: { readonly id: string };
}

/** Which credentials to take. Every key is required: nothing is taken by default. */
export interface CopyCredentialsTake {
	readonly password: boolean;
	readonly secondFactor: boolean;
	readonly passkeys: boolean;
	readonly socialLinks: boolean;
}

export interface CopyCredentialsOptions {
	readonly from: CopyCredentialsSide;
	readonly to: CopyCredentialsSide;
	readonly take: CopyCredentialsTake;
}

/** What a run did with one kind: counted, never listed. */
export interface CopyCredentialsCount {
	readonly copied: number;
	/** Already on the target user, so left as it is. */
	readonly skipped: number;
}

/** What a run did with the passkeys: counted, never listed. */
export interface CopyCredentialsPasskeyCount extends CopyCredentialsCount {
	/** Registered to another user of the target instance: left to that user. */
	readonly held: number;
	/** Registered to this target user with another public key: left as it is, to look into. */
	readonly conflicts: number;
}

/**
 * What a run did. **Counts and states only**: no hash, secret, seed, recovery
 * code, credential id or provider subject.
 */
export interface CopyCredentialsReport {
	/**
	 * `'copied'`; `'unchanged'` when the target holds this very hash;
	 * `'kept-target'` when it holds another one (never overwritten); `'none'`
	 * when the source has none; `'not-taken'` when `take.password` was false.
	 */
	readonly password:
		| 'copied'
		| 'unchanged'
		| 'kept-target'
		| 'none'
		| 'not-taken';
	/**
	 * `'copied'`; `'unchanged'` when the target holds the same secret; `'none'`
	 * when the source has no active factor; `'not-taken'`.
	 */
	readonly secondFactor: 'copied' | 'unchanged' | 'none' | 'not-taken';
	/**
	 * `true` exactly when `secondFactor` is `'copied'`: the factor arrived with
	 * no recovery code, because they are keyed to the user id and the
	 * instance's sealing key and cannot be copied. The user mints new ones
	 * (`secondFactor.regenerateRecoveryCodes`).
	 */
	readonly recoveryCodesReset: boolean;
	readonly passkeys: CopyCredentialsPasskeyCount;
	readonly socialLinks: CopyCredentialsCount;
}
