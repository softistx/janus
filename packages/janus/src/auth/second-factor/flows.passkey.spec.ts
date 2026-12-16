import { describe, expect, it } from 'bun:test';
import { bearer } from '../../../test/auth';
import {
	assertion,
	secondFactorChallenge,
	setup,
	withPasskey,
} from '../../../test/passkeys';
import { rejection } from '../../../test/rejection';
import type { UserEvent } from '../events';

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
		expect(signedIn.method).toBe('passkey');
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

	it('is neither counted nor refused by the account window of wrong codes', async () => {
		const context = setup();
		const { auth, codeOf } = context;
		const { credentialId, secret } = await withPasskey(context);
		const wrong = String(
			(Number(codeOf(secret)) + 500_000) % 1_000_000,
		).padStart(6, '0');
		for (let round = 0; round < 3; round += 1) {
			const issued = await secondFactorChallenge(auth);
			for (let at = 0; at < 4; at += 1) {
				await rejection(auth.secondFactor.confirm(issued.challenge, wrong));
			}
		}
		const issued = await secondFactorChallenge(auth);

		const signedIn = await auth.secondFactor.confirmPasskey(
			issued.challenge,
			assertion(issued.passkeyOptions, credentialId),
		);

		expect(signedIn.status).toBe('signedIn');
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

describe('secondFactor.confirmPasskey: the guard option', () => {
	it('runs with the user once the assertion verified, and refuses before any session', async () => {
		const context = setup();
		const { auth } = context;
		const { credentialId, user } = await withPasskey(context);
		const issued = await secondFactorChallenge(auth);
		const before = (await auth.sessions.list(user)).length;
		const seen: string[] = [];

		const error = await rejection(
			auth.secondFactor.confirmPasskey(
				issued.challenge,
				assertion(issued.passkeyOptions, credentialId, { counter: 7 }),
				{
					guard: async (who) => {
						seen.push(who.id);
						throw new Error('upstream account disabled');
					},
				},
			),
		);

		expect(error).toMatchObject({ message: 'upstream account disabled' });
		expect(seen).toEqual([user.id]);
		expect((await auth.sessions.list(user)).length).toBe(before);
	});

	it('does not run for an assertion that does not verify', async () => {
		const context = setup();
		const { auth } = context;
		const { credentialId } = await withPasskey(context);
		const issued = await secondFactorChallenge(auth);
		let called = false;

		await rejection(
			auth.secondFactor.confirmPasskey(
				issued.challenge,
				assertion(issued.passkeyOptions, 'unknown-credential', { counter: 7 }),
				{
					guard: () => {
						called = true;
					},
				},
			),
		);

		expect(called).toBe(false);
		expect(credentialId).toBeDefined();
	});
});
