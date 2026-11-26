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

/** `invitations.accept` was given no password where the invitee needs to choose one. */
export class PasswordRequiredError extends JanusError {
	override name = 'PasswordRequiredError';
	override readonly code = 'PASSWORD_REQUIRED' as const;
}
