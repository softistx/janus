import { describe, expect, it } from 'bun:test';
import type { JanusErrorCode } from './codes';
import { type JanusErrorStatus, statusOf } from './status';

/** The whole table, written out once: a change to it is a change to this list. */
const table = [
	['STORE_FAILED', 503],
	['NOT_FOUND', 404],
	['LOGIN_TAKEN', 409],
	['EMAIL_CHANGE_NEEDS_PROOF', 409],
	['PHONE_CHANGE_NEEDS_PROOF', 409],
	['VERSION_CONFLICT', 409],
	['INVITATION_PENDING', 409],
	['USER_INVALID', 400],
	['PASSWORD_TOO_SHORT', 400],
	['CREDENTIALS_INVALID', 401],
	['HASH_UNSUPPORTED', 400],
	['USER_INACTIVE', 403],
	['EMAIL_UNVERIFIED', 403],
	['STEP_UP_REQUIRED', 403],
	['TOKEN_UNKNOWN', 400],
	['TOKEN_SPENT', 400],
	['TOKEN_EXPIRED', 400],
	['TOKEN_STALE', 400],
	['CODE_INVALID', 401],
	['MAIL_THROTTLED', 429],
	['SECOND_FACTOR_NOT_ENROLLED', 409],
	['SECOND_FACTOR_ACTIVE', 409],
	['AVATAR_ID_INVALID', 400],
	['INVALID_CURSOR', 400],
	['CURSOR_FILTER_MISMATCH', 400],
	['UNSUPPORTED', 501],
	['PERMISSION_DEPTH', 500],
	['API_KEY_LIMIT', 409],
	['API_KEY_NOT_STANDING', 409],
	['API_KEY_INVALID', 400],
	['API_KEY_REFUSED', 403],
	['INVITATION_INVALID', 400],
	['INVITATION_LIMIT', 409],
	['INVITATION_NOT_PENDING', 409],
	['INVITATION_REFUSED', 403],
	['PASSWORD_REQUIRED', 400],
	['FLOW_EXPIRED', 400],
	['FLOW_MISMATCH', 400],
	['FLOW_PURPOSE_MISMATCH', 400],
	['RETURN_TO_INVALID', 400],
	['PROVIDER_ERROR', 502],
	['SOCIAL_PROVIDER_UNKNOWN', 404],
	['SIGN_UP_DISABLED', 403],
	['SOCIAL_STEP_UP_UNMET', 403],
	['EMAIL_NOT_VERIFIED_FOR_LINK', 409],
	['SOCIAL_ACCOUNT_TAKEN', 409],
	['LAST_SIGN_IN_METHOD', 409],
	['MAGIC_LINK_DISABLED', 404],
	['PASSKEY_INVALID', 400],
	['PASSKEY_TAKEN', 409],
	['PASSKEY_LIMIT', 409],
] as const satisfies readonly (readonly [JanusErrorCode, JanusErrorStatus])[];

/** Fails the typecheck when a code is missing from the table. */
const exhaustive: [Exclude<JanusErrorCode, (typeof table)[number][0]>] extends [
	never,
]
	? true
	: false = true;

describe('statusOf()', () => {
	it('answers every code the status of the table', () => {
		expect(exhaustive).toBe(true);
		for (const [code, status] of table) {
			expect([code, statusOf(code)]).toEqual([code, status]);
		}
	});

	it('answers 503 to STORE_FAILED alone — an outage is not a negative answer', () => {
		const codes = table.map(([code]) => code);
		expect(codes.filter((code) => statusOf(code) === 503)).toEqual([
			'STORE_FAILED',
		]);
	});
});
