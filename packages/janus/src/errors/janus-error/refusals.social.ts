import { JanusError } from './base';
import type { JanusErrorCode } from './codes';
import type { JanusErrorOptions } from './options';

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
