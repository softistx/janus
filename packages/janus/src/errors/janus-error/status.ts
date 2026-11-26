import type { JanusErrorCode } from './codes';

/**
 * Every HTTP status `statusOf` answers: a union of literals, so a framework
 * whose response takes a narrower type than `number` accepts it as it is.
 */
export type JanusErrorStatus =
	| 400
	| 401
	| 403
	| 404
	| 409
	| 429
	| 500
	| 501
	| 502
	| 503;

/**
 * The HTTP status each code deserves — the one table the integrations share,
 * so a Hono route and a GraphQL field answer the same code the same way.
 * Exhaustive: a code added to `JanusErrorCode` stops this file compiling
 * instead of answering `undefined`.
 *
 * `STORE_FAILED` is 503 and nothing else — **an outage is not a negative
 * answer**, and a 401 or a 404 would tell every user they do not exist.
 *
 * ```ts
 * if (error instanceof JanusError) return Response.json({ code: error.code }, { status: statusOf(error.code) });
 * ```
 */
export function statusOf(code: JanusErrorCode): JanusErrorStatus {
	switch (code) {
		case 'STORE_FAILED':
			return 503;
		case 'NOT_FOUND':
		case 'SOCIAL_PROVIDER_UNKNOWN':
		case 'MAGIC_LINK_DISABLED':
			return 404;
		case 'LOGIN_TAKEN':
		case 'EMAIL_CHANGE_NEEDS_PROOF':
		case 'PHONE_CHANGE_NEEDS_PROOF':
		case 'VERSION_CONFLICT':
		case 'INVITATION_PENDING':
		case 'INVITATION_LIMIT':
		case 'INVITATION_NOT_PENDING':
		case 'SECOND_FACTOR_NOT_ENROLLED':
		case 'SECOND_FACTOR_ACTIVE':
		case 'API_KEY_LIMIT':
		case 'API_KEY_NOT_STANDING':
		case 'EMAIL_NOT_VERIFIED_FOR_LINK':
		case 'SOCIAL_ACCOUNT_TAKEN':
		case 'LAST_SIGN_IN_METHOD':
		case 'PASSKEY_TAKEN':
		case 'PASSKEY_LIMIT':
			return 409;
		case 'USER_INVALID':
		case 'AVATAR_ID_INVALID':
		case 'PASSWORD_TOO_SHORT':
		case 'HASH_UNSUPPORTED':
		case 'INVALID_CURSOR':
		case 'CURSOR_FILTER_MISMATCH':
		case 'TOKEN_UNKNOWN':
		case 'TOKEN_SPENT':
		case 'TOKEN_EXPIRED':
		case 'TOKEN_STALE':
		case 'API_KEY_INVALID':
		case 'INVITATION_INVALID':
		case 'PASSWORD_REQUIRED':
		case 'FLOW_EXPIRED':
		case 'FLOW_MISMATCH':
		case 'FLOW_PURPOSE_MISMATCH':
		case 'RETURN_TO_INVALID':
		case 'PASSKEY_INVALID':
			return 400;
		case 'CREDENTIALS_INVALID':
		case 'CODE_INVALID':
			return 401;
		case 'API_KEY_REFUSED':
		case 'INVITATION_REFUSED':
		case 'USER_INACTIVE':
		case 'EMAIL_UNVERIFIED':
		case 'STEP_UP_REQUIRED':
		case 'SIGN_UP_DISABLED':
		case 'SOCIAL_STEP_UP_UNMET':
			return 403;
		case 'MAIL_THROTTLED':
			return 429;
		case 'UNSUPPORTED':
			return 501;
		case 'PERMISSION_DEPTH':
			return 500;
		case 'PROVIDER_ERROR':
			return 502;
	}
}
