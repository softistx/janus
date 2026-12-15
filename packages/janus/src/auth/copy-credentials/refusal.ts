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

export class CopyCredentialsRefusal extends TypeError {
	override readonly name = 'CopyCredentialsRefusal';
	readonly reason: CopyCredentialsReason;

	constructor(reason: CopyCredentialsReason, message: string) {
		super(message);
		this.reason = reason;
	}
}
