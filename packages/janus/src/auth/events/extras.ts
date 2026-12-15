import type { CopyCredentialsReport } from '../copy-credentials/types';
import type { SocialProfileClaims } from '../types/social-profile';

/**
 * What a user event carries beyond the user, on the types that do: the
 * values the write replaced and the few facts a notice needs. Each stays in
 * the process — `@softistx/janus-webhooks` posts none of them.
 */
export interface EventExtras {
	/**
	 * On `user.emailChanged` only: the address the user had before, as it was
	 * stored — `null` when they had none. So a notice can reach the inbox the
	 * account was just taken from; the new address is on the user. Absent
	 * from every other type, and from an event a webhook delivered.
	 */
	readonly formerEmail?: string | null;
	/**
	 * On `user.phoneChanged` only: the number the user had before, as it was
	 * stored — `null` when they had none. The new number is on the user. Absent
	 * from every other type, and from an event a webhook delivered.
	 */
	readonly formerPhone?: string | null;
	/**
	 * On `user.newDeviceSignedIn` only: the session the new device opened —
	 * to sign it out from a "this wasn't me" page. Absent from every other
	 * type, and from an event a webhook delivered.
	 */
	readonly sessionId?: string;
	/**
	 * On `user.avatarChanged` and `user.avatarRemoved` only: the avatar id the
	 * user had before — `null` on a first `avatar.set` — so the application can
	 * delete that image from its storage. Always a string on
	 * `user.avatarRemoved`. Absent from every other type, and from an event a
	 * webhook delivered.
	 */
	readonly formerAvatarId?: string | null;
	/**
	 * On `user.passwordChanged` only: `true` when the user had no password
	 * before the write — `setPassword` on an account created without a
	 * credential — and `false` for a change, or a first proof that dropped a
	 * password. Absent from every other type, and from an event a webhook
	 * delivered.
	 */
	readonly first?: boolean;
	/**
	 * On `user.socialLinked` and `user.socialUnlinked` only: the application's
	 * name for the provider (`'google'`). **Never the provider's account id**,
	 * nor its e-mail. Absent from every other type.
	 */
	readonly provider?: string;
	/**
	 * On `user.socialLinked` only: the profile the provider reported (`name`,
	 * `picture`), checked as `SocialProfileClaims` says; `{}` when it reported
	 * none. Data, never a trust signal. Stays in the process: an event a webhook
	 * delivers does not carry it. Absent from every other type.
	 */
	readonly profile?: SocialProfileClaims;
	/**
	 * On the three passkey events only: which passkey, and
	 * the name the user gave it — for a "passkey added" or "clone suspected"
	 * notice. Stays in the
	 * process, like `formerEmail`: an event a webhook delivers does not carry it.
	 */
	readonly passkey?: {
		readonly credentialId: string;
		readonly name: string;
	};
	/**
	 * On `user.apiKeyRevoked` only: how many keys the call revoked, 1 or more.
	 * Never a key id or a secret. Stays in the process: an event a webhook
	 * delivers does not carry it.
	 */
	readonly count?: number;
	/**
	 * On `user.credentialsCopied` only: what the run did, as the report of
	 * `copyCredentials` says it — states and counts, never a secret, a hash, a
	 * credential id or a provider account. Stays in the process: an event a
	 * webhook delivers does not carry it.
	 */
	readonly credentials?: CopyCredentialsReport;
	/**
	 * On `user.credentialsCopied` only: `true` when the run stopped (a refusal
	 * or a store failure) with some of what it wrote still stored, so
	 * `credentials` is what stayed, not what was asked. Absent on a complete
	 * copy. Stays in the process, like `credentials`.
	 */
	readonly partial?: boolean;
}
