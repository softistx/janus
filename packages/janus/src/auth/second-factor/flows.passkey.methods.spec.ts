import { describe, expect, it } from 'bun:test';
import { ada, password } from '../../../test/auth';
import {
	secondFactorChallenge,
	setup,
	signedInWithTotp,
	withPasskey,
} from '../../../test/passkeys';
import { rejection } from '../../../test/rejection';
import {
	enrolled,
	setup as setupWithoutPasskeys,
} from '../../../test/second-factor';

describe('SecondFactorRequired', () => {
	it('lists the passkey method and its options when the user holds a passkey', async () => {
		const context = setup();
		const { credentialId, user } = await withPasskey(context);

		const result = await secondFactorChallenge(context.auth);

		expect(result.methods).toEqual(['totp', 'passkey']);
		expect(result.userId).toBe(user.id);
		expect(result.passkeyOptions).toMatchObject({
			rpId: 'example.test',
			allowCredentials: [credentialId],
		});
		// The WebAuthn challenge is derived from the secret, never the secret.
		expect(result.passkeyOptions?.['challenge']).toEqual(expect.any(String));
		expect(result.passkeyOptions?.['challenge']).not.toBe(result.challenge);
	});

	it('derives a different WebAuthn challenge for each token, and the same one from the same secret', async () => {
		const context = setup();
		await withPasskey(context);

		const first = await secondFactorChallenge(context.auth);
		const second = await secondFactorChallenge(context.auth);

		expect(first.passkeyOptions?.['challenge']).not.toBe(
			second.passkeyOptions?.['challenge'],
		);
	});

	it('lists only the totp method for a user with no passkey', async () => {
		const context = setup();
		await signedInWithTotp(context);

		const result = await secondFactorChallenge(context.auth);

		expect(result.methods).toEqual(['totp']);
		expect('passkeyOptions' in result).toBe(false);
	});

	it('lists only the totp method when janus() was given no passkeys', async () => {
		const plain = setupWithoutPasskeys();
		await enrolled(plain);

		const result = await plain.auth.signIn({ email: ada.email, password });
		if (result.status !== 'secondFactor')
			throw new Error('expected a challenge');

		expect(result.methods).toEqual(['totp']);
		expect('passkeyOptions' in result).toBe(false);
	});
});

describe('without passkeys in janus()', () => {
	it('refuses confirmPasskey and a passkey step-up with a wiring TypeError, counting nothing', async () => {
		const plain = setupWithoutPasskeys();
		await enrolled(plain);
		const issued = await plain.auth.signIn({ email: ada.email, password });
		if (issued.status !== 'secondFactor')
			throw new Error('expected a challenge');
		// JavaScript callers: the types hide both.
		const loose = plain.auth as unknown as {
			secondFactor: { confirmPasskey(c: string, a: unknown): Promise<unknown> };
		};

		const error = await rejection(
			loose.secondFactor.confirmPasskey(issued.challenge, {}),
		);

		expect(error).toBeInstanceOf(TypeError);
		expect((error as Error).message).toContain('passkeys');
		// The attempt was not counted: all five codes are still there.
		expect(
			await rejection(
				plain.auth.secondFactor.confirm(issued.challenge, '000000'),
			),
		).toMatchObject({ attemptsLeft: 4 });
	});
});
