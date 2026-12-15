/**
 * Why `copyCredentials` refused. A bare `TypeError` subclass, like the other
 * wiring refusals: the call is made by operator tooling, never by a request,
 * so it carries no `JanusErrorCode` and no HTTP status. Its `reason` is a
 * closed list a script can switch on; its message names no secret, hash, seed
 * or credential id.
 */

export type CopyCredentialsReason =
	| 'invalid-options'
	| 'unknown-instance'
	| 'same-user'
	| 'source-missing'
	| 'target-missing'
	| 'source-disabled'
	| 'target-disabled'
	| 'source-unproved'
	| 'target-unproved'
	| 'same-instance'
	| 'second-factor-required'
	| 'password-unsupported'
	| 'password-unverifiable'
	| 'second-factor-unconfigured'
	| 'secret-unreadable'
	| 'second-factor-differs'
	| 'passkeys-unconfigured'
	| 'passkey-held'
	| 'passkey-rpid-unlisted'
	| 'passkey-limit'
	| 'passkey-needs-second-factor'
	| 'social-unconfigured'
	| 'social-provider-unknown'
	| 'social-link-held';

/**
 * The reasons that can also come once the run has begun to write: the target
 * changed between two of its writes (a race), or an insert found the
 * credential held by someone else meanwhile. Such a refusal withdraws its own
 * step and, when `afterWrite` is `true`, leaves what earlier steps wrote (the password and second factor of
 * the user write, the passkeys or links that passed their own check); the
 * rest of its own step is withdrawn. Run the call again once the cause is
 * gone: each kind skips what the target already holds.
 */
export const AFTER_WRITE_REASONS: readonly CopyCredentialsReason[] = [
	'target-missing',
	'target-disabled',
	'target-unproved',
	'passkey-needs-second-factor',
	'passkey-held',
	'social-link-held',
];

export class CopyCredentialsRefusal extends TypeError {
	override readonly name = 'CopyCredentialsRefusal';
	readonly reason: CopyCredentialsReason;
	/**
	 * `true` when something this run wrote is still stored on the target when
	 * it stops: the password or second factor, or passkeys or links not
	 * withdrawn. `false` when nothing remains (a refusal before any write, or
	 * a step fully withdrawn). Set by `copyCredentials` as the run ends; see
	 * `copiedBeforeFailure` for the report of what stayed, which also covers
	 * a failure that is not a refusal.
	 */
	readonly afterWrite: boolean;

	constructor(
		reason: CopyCredentialsReason,
		message: string,
		afterWrite = false,
	) {
		super(message);
		this.reason = reason;
		this.afterWrite = afterWrite;
	}
}
