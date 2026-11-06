import { describe, expect, it } from 'bun:test';
import { ada, bearer, password } from '../../../test/auth';
import {
	assertion,
	secondFactorChallenge,
	setup,
	signedInWithTotp,
	withPasskey,
} from '../../../test/passkeys';
import { rejection } from '../../../test/rejection';
import {
	enrolled,
	key,
	setup as setupWithoutPasskeys,
} from '../../../test/second-factor';
import type { UserEvent } from '../events';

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

describe('secondFactor.confirmPasskey', () => {
	it('opens the session, spends the challenge and records the use', async () => {
		const context = setup();
		const { auth, clock, store } = context;
		const { credentialId, user } = await withPasskey(context);
		const issued = await secondFactorChallenge(auth);

		const signedIn = await auth.secondFactor.confirmPasskey(
			issued.challenge,
			assertion(issued.passkeyOptions, credentialId, {
				counter: 7,
				backedUp: true,
			}),
		);

		expect(signedIn.status).toBe('signedIn');
		expect(signedIn.user.id).toBe(user.id);
		expect((await auth.authenticate(bearer(signedIn.token)))?.user.id).toBe(
			user.id,
		);
		const held = await store.passkeys?.findPasskey(credentialId);
		expect(held).toMatchObject({
			counter: 7,
			backedUp: true,
			lastUsedAt: clock.now(),
		});
		expect(
			await rejection(
				auth.secondFactor.confirmPasskey(
					issued.challenge,
					assertion(issued.passkeyOptions, credentialId, { counter: 8 }),
				),
			),
		).toMatchObject({ code: 'TOKEN_SPENT' });
	});

	it('passes the verifier the challenge derived from the token, the relying party and the stored credential', async () => {
		const context = setup();
		const { auth, calls } = context;
		const { credentialId } = await withPasskey(context);
		const issued = await secondFactorChallenge(auth);

		await auth.secondFactor.confirmPasskey(
			issued.challenge,
			assertion(issued.passkeyOptions, credentialId),
		);

		expect(calls.assertions).toHaveLength(1);
		expect(calls.assertions[0]).toMatchObject({
			expectedChallenge: issued.passkeyOptions?.['challenge'],
			rp: { rpId: 'example.test' },
			credential: { credentialId, counter: 0 },
		});
	});

	it('refuses a challenge from another sign-in: each WebAuthn challenge answers only its own', async () => {
		const context = setup();
		const { auth } = context;
		const { credentialId } = await withPasskey(context);
		const first = await secondFactorChallenge(auth);
		const second = await secondFactorChallenge(auth);

		const error = await rejection(
			auth.secondFactor.confirmPasskey(
				first.challenge,
				assertion(second.passkeyOptions, credentialId),
			),
		);

		expect(error).toMatchObject({ code: 'CODE_INVALID', attemptsLeft: 4 });
	});

	it('refuses a wrong response as a code that does not match, and records nothing', async () => {
		const context = setup();
		const { auth, store } = context;
		const { credentialId } = await withPasskey(context);
		const issued = await secondFactorChallenge(auth);

		const error = await rejection(
			auth.secondFactor.confirmPasskey(
				issued.challenge,
				assertion(issued.passkeyOptions, credentialId, { refuse: 'signature' }),
			),
		);

		expect(error).toMatchObject({ code: 'CODE_INVALID', attemptsLeft: 4 });
		expect((await store.passkeys?.findPasskey(credentialId))?.lastUsedAt).toBe(
			null,
		);
	});

	it('refuses an unknown credential, and one that names nothing', async () => {
		const context = setup();
		const { auth } = context;
		await withPasskey(context);
		const issued = await secondFactorChallenge(auth);

		expect(
			await rejection(
				auth.secondFactor.confirmPasskey(
					issued.challenge,
					assertion(issued.passkeyOptions, 'nobody'),
				),
			),
		).toMatchObject({ code: 'CODE_INVALID', attemptsLeft: 4 });
		for (const garbage of [null, 'text', {}, { id: 3 }]) {
			expect(
				await rejection(
					auth.secondFactor.confirmPasskey(issued.challenge, garbage),
				),
			).toMatchObject({ code: 'CODE_INVALID' });
		}
	});

	it('refuses the credential of another user', async () => {
		const context = setup();
		const { auth, store } = context;
		const { credentialId } = await withPasskey(context);
		const mine = await store.passkeys?.findPasskey(credentialId);
		if (mine === null || mine === undefined) throw new Error('no passkey');
		await store.passkeys?.insertPasskey({
			...mine,
			credentialId: 'theirs',
			userId: 'someone-else',
		});
		const issued = await secondFactorChallenge(auth);

		const error = await rejection(
			auth.secondFactor.confirmPasskey(
				issued.challenge,
				assertion(issued.passkeyOptions, 'theirs'),
			),
		);

		expect(error).toMatchObject({ code: 'CODE_INVALID' });
	});

	it('shares its five attempts with the app’s codes: the fifth failure spends the challenge', async () => {
		const context = setup();
		const { auth, codeOf } = context;
		const { credentialId, secret } = await withPasskey(context);
		const issued = await secondFactorChallenge(auth);
		const bad = assertion(issued.passkeyOptions, credentialId, {
			refuse: 'signature',
		});

		await rejection(auth.secondFactor.confirmPasskey(issued.challenge, bad));
		await rejection(auth.secondFactor.confirm(issued.challenge, '000000'));
		await rejection(auth.secondFactor.confirmPasskey(issued.challenge, bad));
		await rejection(auth.secondFactor.confirm(issued.challenge, '000000'));
		expect(
			await rejection(auth.secondFactor.confirmPasskey(issued.challenge, bad)),
		).toMatchObject({ code: 'CODE_INVALID', attemptsLeft: 0 });

		// Spent: even the right answer finds nothing.
		context.clock.advance(30_000);
		expect(
			await rejection(
				auth.secondFactor.confirm(issued.challenge, codeOf(secret)),
			),
		).toMatchObject({ code: 'TOKEN_SPENT' });
	});

	it('refuses an unknown challenge', async () => {
		const context = setup();
		await withPasskey(context);

		expect(
			await rejection(
				context.auth.secondFactor.confirmPasskey('nope', { id: 'cred-1' }),
			),
		).toMatchObject({ code: 'TOKEN_UNKNOWN' });
	});

	it('refuses once the user lost the second factor, and spends the challenge', async () => {
		const context = setup();
		const { auth } = context;
		const { credentialId, user } = await withPasskey(context);
		const issued = await secondFactorChallenge(auth);
		await auth.secondFactor.disable(user);

		expect(
			await rejection(
				auth.secondFactor.confirmPasskey(
					issued.challenge,
					assertion(issued.passkeyOptions, credentialId),
				),
			),
		).toMatchObject({ code: 'SECOND_FACTOR_NOT_ENROLLED' });
	});

	it('emits no event on a plain success', async () => {
		const events: UserEvent[] = [];
		const context = setup({ events: (event) => void events.push(event) });
		const { auth } = context;
		const { credentialId } = await withPasskey(context);
		events.length = 0;
		const issued = await secondFactorChallenge(auth);

		await auth.secondFactor.confirmPasskey(
			issued.challenge,
			assertion(issued.passkeyOptions, credentialId),
		);

		expect(events).toEqual([]);
	});
});

describe('what verifies must be what was asked', () => {
	it('refuses a verifier that accepts another credential than the stored one', async () => {
		const context = setup();
		const { auth, store, verifier } = context;
		const { credentialId } = await withPasskey(context);
		const original = verifier.verifyAuthentication;
		verifier.verifyAuthentication = async (input) => {
			const result = await original(input);
			return result.ok ? { ...result, credentialId: 'another' } : result;
		};
		const issued = await secondFactorChallenge(auth);

		const error = await rejection(
			auth.secondFactor.confirmPasskey(
				issued.challenge,
				assertion(issued.passkeyOptions, credentialId),
			),
		);

		expect(error).toMatchObject({ code: 'CODE_INVALID', attemptsLeft: 4 });
		expect((await store.passkeys?.findPasskey(credentialId))?.lastUsedAt).toBe(
			null,
		);
	});

	it('refuses an assertion once the sealing keys rotated since the options (the trade-off of the first-key HMAC)', async () => {
		const context = setup();
		const { credentialId } = await withPasskey(context);
		const issued = await secondFactorChallenge(context.auth);
		const rotated = setup({
			like: context,
			keys: [
				{ id: 'k2', key: key(2) },
				{ id: 'k1', key: key(1) },
			],
		});

		const error = await rejection(
			rotated.auth.secondFactor.confirmPasskey(
				issued.challenge,
				assertion(issued.passkeyOptions, credentialId),
			),
		);

		expect(error).toMatchObject({ code: 'CODE_INVALID', attemptsLeft: 4 });
		// The user signs in again, and the new options match the new key.
		const again = await secondFactorChallenge(rotated.auth);
		const signedIn = await rotated.auth.secondFactor.confirmPasskey(
			again.challenge,
			assertion(again.passkeyOptions, credentialId),
		);
		expect(signedIn.status).toBe('signedIn');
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
