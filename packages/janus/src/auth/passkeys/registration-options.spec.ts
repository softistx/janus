import { describe, expect, it } from 'bun:test';
import {
	setup,
	signedInWithoutTotp,
	signedInWithTotp,
} from '../../../test/passkeys';
import { rejection } from '../../../test/rejection';
import { hashSecret } from '../secrets';

describe('passkeys.registrationOptions', () => {
	it('answers the verifier’s options for a challenge it stored hashed, for five minutes', async () => {
		const context = setup();
		const { user } = await signedInWithTotp(context);

		const issued = await context.auth.passkeys.registrationOptions(user);

		expect(issued.options).toEqual({
			challenge: issued.challenge,
			rpId: 'example.test',
		});
		expect(issued.challenge).toMatch(/^[A-Za-z0-9_-]{43}$/);
		expect(issued.expiresAt).toEqual(
			new Date(context.clock.now().getTime() + 5 * 60_000),
		);
		const stored = await context.store.tokens.consumeToken(
			hashSecret(issued.challenge),
			'passkeyRegistration',
			context.clock.now(),
		);
		expect(stored).toMatchObject({
			kind: 'passkeyRegistration',
			userId: user.id,
			spentAt: null,
			expiresAt: issued.expiresAt,
		});
		expect(JSON.stringify(stored)).not.toContain(issued.challenge);
	});

	it('gives the verifier the relying party, an opaque handle, and no credentials to exclude yet', async () => {
		const context = setup();
		const { user } = await signedInWithTotp(context);

		await context.auth.passkeys.registrationOptions(user);

		const [input] = context.calls.options;
		expect(input?.rp).toEqual({
			rpId: 'example.test',
			rpName: 'Clinic',
			origins: ['https://app.example.test'],
			userVerification: 'preferred',
		});
		expect(input?.exclude).toEqual([]);
		expect(input?.user.name).toBe('ada@example.test');
		expect(input?.user.handle).toBe(Buffer.from(user.id).toString('base64url'));
		expect(input?.user.handle).not.toContain('ada');
	});

	it('excludes the credentials the user already holds', async () => {
		const context = setup();
		const { user, current } = await signedInWithTotp(context);
		const first = await context.auth.passkeys.registrationOptions(user);
		await context.auth.passkeys.register(current, {
			challenge: first.challenge,
			response: { challenge: first.challenge, credentialId: 'cred-1' },
			name: 'Laptop',
		});

		await context.auth.passkeys.registrationOptions(user);

		expect(context.calls.options.at(-1)?.exclude).toEqual([
			{ credentialId: 'cred-1', transports: ['internal'] },
		]);
	});

	it('spends the user’s other live registration challenges: only the last one registers', async () => {
		const context = setup();
		const { user, current } = await signedInWithTotp(context);
		const first = await context.auth.passkeys.registrationOptions(user);
		const second = await context.auth.passkeys.registrationOptions(user);

		const stale = await rejection(
			context.auth.passkeys.register(current, {
				challenge: first.challenge,
				response: { challenge: first.challenge, credentialId: 'cred-1' },
				name: 'Laptop',
			}),
		);
		const fresh = await context.auth.passkeys.register(current, {
			challenge: second.challenge,
			response: { challenge: second.challenge, credentialId: 'cred-1' },
			name: 'Laptop',
		});

		expect(stale).toMatchObject({ code: 'TOKEN_SPENT' });
		expect(fresh.credentialId).toBe('cred-1');
	});

	it('refuses a user whose TOTP is not active, and issues nothing', async () => {
		const context = setup();
		const { user } = await signedInWithoutTotp(context);

		const refusal = await rejection(
			context.auth.passkeys.registrationOptions(user),
		);

		expect(refusal).toMatchObject({
			code: 'SECOND_FACTOR_NOT_ENROLLED',
			userId: user.id,
		});
		expect(context.calls.options).toEqual([]);
	});

	it('refuses a TOTP that is enrolled but not yet active', async () => {
		const context = setup();
		const { user } = await signedInWithoutTotp(context);
		await context.auth.secondFactor.enroll(user);

		const refusal = await rejection(
			context.auth.passkeys.registrationOptions(user),
		);

		expect(refusal).toMatchObject({ code: 'SECOND_FACTOR_NOT_ENROLLED' });
	});

	it('refuses an unknown user with NOT_FOUND', async () => {
		const { auth } = setup();

		const refusal = await rejection(
			auth.passkeys.registrationOptions('not-an-id'),
		);

		expect(refusal).toMatchObject({ code: 'NOT_FOUND' });
	});

	it('refuses an inactive user', async () => {
		const context = setup();
		const { user } = await signedInWithTotp(context);
		await context.auth.setActive(user, false);

		const refusal = await rejection(
			context.auth.passkeys.registrationOptions(user),
		);

		expect(refusal).toMatchObject({ code: 'USER_INACTIVE' });
	});
});
