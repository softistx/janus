import { JanusError } from './base';
import type { JanusErrorCode } from './codes';
import type { JanusErrorOptions } from './options';

/** The fields failed the user type's schema. */
export class UserInvalidError extends JanusError {
	override name = 'UserInvalidError';
	override readonly code = 'USER_INVALID' as const;
}

/** The avatar id given to `avatar.set` is not an acceptable id. */
export class AvatarIdInvalidError extends JanusError {
	override name = 'AvatarIdInvalidError';
	override readonly code = 'AVATAR_ID_INVALID' as const;
}

/** A password too short, credentials that do not match, or a hash format nobody reads. */
export class CredentialError extends JanusError {
	override name = 'CredentialError';
	override readonly code: JanusErrorCode;

	constructor(
		code: Extract<
			JanusErrorCode,
			'PASSWORD_TOO_SHORT' | 'CREDENTIALS_INVALID' | 'HASH_UNSUPPORTED'
		>,
		message: string,
		options?: JanusErrorOptions,
	) {
		super(message, options);
		this.code = code;
	}
}

/** The user is inactive, and the password given was the right one. */
export class UserInactiveError extends JanusError {
	override name = 'UserInactiveError';
	override readonly code = 'USER_INACTIVE' as const;
}

/** The password was right, the e-mail was never verified, and the user type requires it. */
export class EmailUnverifiedError extends JanusError {
	override name = 'EmailUnverifiedError';
	override readonly code = 'EMAIL_UNVERIFIED' as const;
}

/** `update` would move the e-mail of a user who holds a second factor or a passkey (`EMAIL_CHANGE_NEEDS_PROOF`, 409). */
export class EmailChangeNeedsProofError extends JanusError {
	override name = 'EmailChangeNeedsProofError';
	override readonly code = 'EMAIL_CHANGE_NEEDS_PROOF' as const;
}

/**
 * A phone number that needs proving first (`PHONE_CHANGE_NEEDS_PROOF`, 409):
 * set or moved on a user who holds a second factor or a passkey, unproved
 * while one is enrolled, or confirmed by code on an account whose e-mail is proved.
 */
export class PhoneChangeNeedsProofError extends JanusError {
	override name = 'PhoneChangeNeedsProofError';
	override readonly code = 'PHONE_CHANGE_NEEDS_PROOF' as const;
}

/**
 * A one-time token that is unknown, already spent, lapsed, or sent to an
 * e-mail the user no longer has — or a one-time code that does not match.
 */
export class TokenError extends JanusError {
	override name = 'TokenError';
	override readonly code: JanusErrorCode;

	constructor(
		code: Extract<
			JanusErrorCode,
			| 'TOKEN_UNKNOWN'
			| 'TOKEN_SPENT'
			| 'TOKEN_EXPIRED'
			| 'TOKEN_STALE'
			| 'CODE_INVALID'
		>,
		message: string,
		options?: JanusErrorOptions,
	) {
		super(message, options);
		this.code = code;
	}
}

/** A second factor asked to change from a state it is not in. */
export class SecondFactorError extends JanusError {
	override name = 'SecondFactorError';
	override readonly code: JanusErrorCode;

	constructor(
		code: Extract<
			JanusErrorCode,
			'SECOND_FACTOR_NOT_ENROLLED' | 'SECOND_FACTOR_ACTIVE'
		>,
		message: string,
		options?: JanusErrorOptions,
	) {
		super(message, options);
		this.code = code;
	}
}

/**
 * The session proved who it is longer ago than the action asks: confirm it
 * with a step-up, then send the request again.
 */
export class StepUpRequiredError extends JanusError {
	override name = 'StepUpRequiredError';
	override readonly code = 'STEP_UP_REQUIRED' as const;
}

/**
 * Too many e-mails asked for one address, or one user, in this window:
 * nothing was issued. Wait `retryAfter` seconds, then ask again.
 */
export class MailThrottledError extends JanusError {
	override name = 'MailThrottledError';
	override readonly code = 'MAIL_THROTTLED' as const;
}

/** A cursor this store did not mint, or one for another ordering. */
export class InvalidCursorError extends JanusError {
	override name = 'InvalidCursorError';
	override readonly code = 'INVALID_CURSOR' as const;
}

/**
 * A cursor replayed against a filter other than the one it was issued for
 * (another scope, status, role, ref or order). Refused, never read as a page
 * of the other list.
 */
export class CursorFilterMismatchError extends JanusError {
	override name = 'CursorFilterMismatchError';
	override readonly code = 'CURSOR_FILTER_MISMATCH' as const;
}

/** The wired store does not implement the optional capability asked for. */
export class UnsupportedError extends JanusError {
	override name = 'UnsupportedError';
	override readonly code = 'UNSUPPORTED' as const;
}

/** A permission check walked deeper than `maxDepth` without an answer. */
export class PermissionDepthError extends JanusError {
	override name = 'PermissionDepthError';
	override readonly code = 'PERMISSION_DEPTH' as const;
}

/** The user already holds `maxActive` standing API keys; none was made. */
export class ApiKeyLimitError extends JanusError {
	override name = 'ApiKeyLimitError';
	override readonly code = 'API_KEY_LIMIT' as const;
}

/** The name, lifetime, scopes or bound object given to `apiKeys.create` is not acceptable. */
export class ApiKeyInvalidError extends JanusError {
	override name = 'ApiKeyInvalidError';
	override readonly code = 'API_KEY_INVALID' as const;
}

/** `apiKeys.service.authorize` refused the service key, or the key cannot be made as asked: nothing was written. */
export class ApiKeyRefusedError extends JanusError {
	override name = 'ApiKeyRefusedError';
	override readonly code = 'API_KEY_REFUSED' as const;
}

/** The code or the input given to an `invitations` call is not acceptable. */
export class InvitationInvalidError extends JanusError {
	override name = 'InvitationInvalidError';
	override readonly code = 'INVITATION_INVALID' as const;
}

/** `invitations.beforeAccept` refused the acceptance: nothing was written, the invitation is still pending. */
export class InvitationRefusedError extends JanusError {
	override name = 'InvitationRefusedError';
	override readonly code = 'INVITATION_REFUSED' as const;
}

/** The scope already holds `maxPending` pending invitations; none was made. */
export class InvitationLimitError extends JanusError {
	override name = 'InvitationLimitError';
	override readonly code = 'INVITATION_LIMIT' as const;
}

/** The invitation is accepted or revoked: it cannot be sent again or revoked. */
export class InvitationNotPendingError extends JanusError {
	override name = 'InvitationNotPendingError';
	override readonly code = 'INVITATION_NOT_PENDING' as const;
}

/** `invitations.accept` was given no password where the invitee needs to choose one. */
export class PasswordRequiredError extends JanusError {
	override name = 'PasswordRequiredError';
	override readonly code = 'PASSWORD_REQUIRED' as const;
}

/** A magic-link call while `magicLink.enabled` is `false` (`MAGIC_LINK_DISABLED`, 404). */
export class MagicLinkDisabledError extends JanusError {
	override name = 'MagicLinkDisabledError';
	override readonly code = 'MAGIC_LINK_DISABLED' as const;
}

/** A social flow that is expired, mismatched, refused, or that the provider failed. */
export class SocialError extends JanusError {
	override name = 'SocialError';
	override readonly code: JanusErrorCode;

	constructor(
		code: Extract<
			JanusErrorCode,
			| 'FLOW_EXPIRED'
			| 'FLOW_MISMATCH'
			| 'FLOW_PURPOSE_MISMATCH'
			| 'RETURN_TO_INVALID'
			| 'PROVIDER_ERROR'
			| 'SOCIAL_PROVIDER_UNKNOWN'
			| 'SOCIAL_STEP_UP_UNMET'
			| 'SIGN_UP_DISABLED'
			| 'EMAIL_NOT_VERIFIED_FOR_LINK'
			| 'SOCIAL_ACCOUNT_TAKEN'
			| 'LAST_SIGN_IN_METHOD'
		>,
		message: string,
		options?: JanusErrorOptions,
	) {
		super(message, options);
		this.code = code;
	}
}

/** The user already holds `maxPerUser` passkeys; none was stored. */
export class PasskeyLimitError extends JanusError {
	override name = 'PasskeyLimitError';
	override readonly code = 'PASSKEY_LIMIT' as const;
}

/**
 * A passkey registration or name that is refused (`PASSKEY_INVALID`, 400;
 * `reason` says why a response did not verify, `field: 'name'` a bad name), or
 * a credential that is already registered (`PASSKEY_TAKEN`, 409).
 */
export class PasskeyError extends JanusError {
	override name = 'PasskeyError';
	override readonly code: JanusErrorCode;

	constructor(
		code: Extract<JanusErrorCode, 'PASSKEY_INVALID' | 'PASSKEY_TAKEN'>,
		message: string,
		options?: JanusErrorOptions,
	) {
		super(message, options);
		this.code = code;
	}
}
