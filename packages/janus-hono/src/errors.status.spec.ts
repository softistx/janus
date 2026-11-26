import { describe, expect, it } from 'bun:test';
import {
	CredentialError,
	InvitationInvalidError,
	InvitationLimitError,
	type JanusErrorCode,
	NotFoundError,
	PasskeyError,
	PasskeyLimitError,
	TokenError,
} from '@softistx/janus';
import { bodyOf, statusOf } from './errors';
import { throwing } from './errors.fixtures';

describe('statusOf()', () => {
	it('gives every code a status, and 503 to STORE_FAILED alone', () => {
		const codes: JanusErrorCode[] = [
			'STORE_FAILED',
			'NOT_FOUND',
			'LOGIN_TAKEN',
			'EMAIL_CHANGE_NEEDS_PROOF',
			'PHONE_CHANGE_NEEDS_PROOF',
			'VERSION_CONFLICT',
			'USER_INVALID',
			'AVATAR_ID_INVALID',
			'PASSWORD_TOO_SHORT',
			'CREDENTIALS_INVALID',
			'HASH_UNSUPPORTED',
			'USER_INACTIVE',
			'EMAIL_UNVERIFIED',
			'TOKEN_UNKNOWN',
			'TOKEN_SPENT',
			'TOKEN_EXPIRED',
			'TOKEN_STALE',
			'CODE_INVALID',
			'MAIL_THROTTLED',
			'SECOND_FACTOR_NOT_ENROLLED',
			'SECOND_FACTOR_ACTIVE',
			'INVALID_CURSOR',
			'CURSOR_FILTER_MISMATCH',
			'UNSUPPORTED',
			'PERMISSION_DEPTH',
			'API_KEY_LIMIT',
			'API_KEY_NOT_STANDING',
			'API_KEY_INVALID',
			'INVITATION_INVALID',
			'INVITATION_LIMIT',
			'INVITATION_NOT_PENDING',
			'INVITATION_PENDING',
			'INVITATION_REFUSED',
			'PASSWORD_REQUIRED',
			'MAGIC_LINK_DISABLED',
		];
		expect(codes.filter((code) => statusOf(code) === 503)).toEqual([
			'STORE_FAILED',
		]);
		for (const code of codes)
			expect(statusOf(code)).toBeGreaterThanOrEqual(400);
	});

	it('answers an invitation refusal with the cap or the field', async () => {
		const limit = await throwing(
			new InvitationLimitError('full', { maxActive: 50 }),
		);
		expect(limit.status).toBe(409);
		expect(await limit.json()).toEqual({
			code: 'INVITATION_LIMIT',
			maxActive: 50,
		});

		const email = await throwing(
			new InvitationInvalidError('bad', { field: 'email' }),
		);
		expect(email.status).toBe(400);
		expect(await email.json()).toEqual({
			code: 'INVITATION_INVALID',
			field: 'email',
		});
	});

	it('answers a passkey refusal with the cap or the field, and never the reason', async () => {
		const limit = await throwing(
			new PasskeyLimitError('full', { maxActive: 10, userId: 'u1' }),
		);
		expect(limit.status).toBe(409);
		expect(await limit.json()).toEqual({
			code: 'PASSKEY_LIMIT',
			maxActive: 10,
		});

		const name = await throwing(
			new PasskeyError('PASSKEY_INVALID', 'bad name', { field: 'name' }),
		);
		expect(name.status).toBe(400);
		expect(await name.json()).toEqual({
			code: 'PASSKEY_INVALID',
			field: 'name',
		});

		const response = await throwing(
			new PasskeyError('PASSKEY_INVALID', 'did not verify', {
				reason: 'challenge',
			}),
		);
		expect(await response.json()).toEqual({ code: 'PASSKEY_INVALID' });
	});

	it('answers a throttled sign-in 401 with retryAfter and the Retry-After header', async () => {
		const response = await throwing(
			new CredentialError('CREDENTIALS_INVALID', 'too many', {
				reason: 'throttled',
				retryAfter: 840,
			}),
		);
		expect(response.status).toBe(401);
		expect(response.headers.get('retry-after')).toBe('840');
		expect(await response.json()).toEqual({
			code: 'CREDENTIALS_INVALID',
			retryAfter: 840,
		});

		const wrong = await throwing(
			new CredentialError('CREDENTIALS_INVALID', 'no match', {
				reason: 'wrongPassword',
			}),
		);
		expect(wrong.headers.get('retry-after')).toBeNull();
	});

	it('keeps a body to its code for every other refusal', () => {
		expect(bodyOf(new NotFoundError('gone'))).toEqual({ code: 'NOT_FOUND' });
	});

	it('answers a wrong code 401, with the attempts its challenge has left', () => {
		const wrong = new TokenError('CODE_INVALID', 'no match', {
			attemptsLeft: 2,
			userId: 'u1',
		});
		expect(statusOf(wrong.code)).toBe(401);
		expect(bodyOf(wrong)).toEqual({ code: 'CODE_INVALID', attemptsLeft: 2 });
		expect(bodyOf(new TokenError('CODE_INVALID', 'no match'))).toEqual({
			code: 'CODE_INVALID',
		});
	});
});
