import { JanusError } from './base';
import type { JanusErrorCode } from './codes';
import type { JanusErrorOptions } from './options';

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

/** A magic-link call while `magicLink.enabled` is `false` (`MAGIC_LINK_DISABLED`, 404). */
export class MagicLinkDisabledError extends JanusError {
	override name = 'MagicLinkDisabledError';
	override readonly code = 'MAGIC_LINK_DISABLED' as const;
}
