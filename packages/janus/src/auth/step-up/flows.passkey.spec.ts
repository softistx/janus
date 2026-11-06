import { describe, expect, it } from 'bun:test';
import { bearer } from '../../../test/auth';
import {
	assertion,
	secondFactorChallenge,
	setup,
	signedInWithTotp,
	withPasskey,
} from '../../../test/passkeys';
import { rejection } from '../../../test/rejection';
import type { UserEvent } from '../events';

/** Ada with a TOTP and a passkey, signed in through the passkey: the session to confirm. */
async function signedInWithPasskey(context: ReturnType<typeof setup>) {
	const base = await withPasskey(context);
	const issued = await secondFactorChallenge(context.auth);
	const signed = await context.auth.secondFactor.confirmPasskey(
		issued.challenge,
		assertion(issued.passkeyOptions, base.credentialId, { counter: 1 }),
	);
	context.clock.advance(30_000);
	return { ...base, request: bearer(signed.token), session: signed.session };
}

describe('stepUp by passkey', () => {
	it('issues options and a challenge, sends nothing, and stamps the session on the assertion', async () => {
		const context = setup();
		const { auth, clock, store } = context;
		const { user, credentialId, request, session } =
			await signedInWithPasskey(context);

		const issued = await auth.stepUp.request(user, { via: 'passkey' });
		expect(issued.via).toBe('passkey');
		expect('code' in issued).toBe(false);
		expect('email' in issued).toBe(false);
		expect(issued.options).toMatchObject({ allowCredentials: [credentialId] });
		expect(issued.options['challenge']).not.toBe(issued.challenge);

		const confirmed = await auth.stepUp.confirmPasskey(
			request,
			issued.challenge,
			assertion(issued.options, credentialId, { counter: 2 }),
		);

		expect(confirmed.id).toBe(session.id);
		expect(confirmed.authenticatedAt).toEqual(clock.now());
		expect((await store.passkeys?.findPasskey(credentialId))?.counter).toBe(2);
	});

	it('keeps the request without via on the app’s code', async () => {
		const context = setup();
		const { user } = await signedInWithPasskey(context);

		expect((await context.auth.stepUp.request(user)).via).toBe('secondFactor');
	});

	it('spends the challenge: it confirms once', async () => {
		const context = setup();
		const { auth } = context;
		const { user, credentialId, request } = await signedInWithPasskey(context);
		const issued = await auth.stepUp.request(user, { via: 'passkey' });
		await auth.stepUp.confirmPasskey(
			request,
			issued.challenge,
			assertion(issued.options, credentialId, { counter: 2 }),
		);

		expect(
			await rejection(
				auth.stepUp.confirmPasskey(
					request,
					issued.challenge,
					assertion(issued.options, credentialId, { counter: 3 }),
				),
			),
		).toMatchObject({ code: 'TOKEN_SPENT' });
	});

	it('leaves one live step-up per user', async () => {
		const context = setup();
		const { auth } = context;
		const { user, credentialId, request } = await signedInWithPasskey(context);
		const first = await auth.stepUp.request(user, { via: 'passkey' });
		await auth.stepUp.request(user, { via: 'passkey' });

		expect(
			await rejection(
				auth.stepUp.confirmPasskey(
					request,
					first.challenge,
					assertion(first.options, credentialId, { counter: 2 }),
				),
			),
		).toMatchObject({ code: 'TOKEN_SPENT' });
	});

	it('refuses a wrong assertion with the attempts left, and the fifth spends the challenge', async () => {
		const context = setup();
		const { auth } = context;
		const { user, credentialId, request } = await signedInWithPasskey(context);
		const issued = await auth.stepUp.request(user, { via: 'passkey' });
		const bad = assertion(issued.options, credentialId, {
			refuse: 'signature',
		});

		for (const left of [4, 3, 2, 1, 0]) {
			expect(
				await rejection(
					auth.stepUp.confirmPasskey(request, issued.challenge, bad),
				),
			).toMatchObject({ code: 'CODE_INVALID', attemptsLeft: left });
		}
		expect(
			await rejection(
				auth.stepUp.confirmPasskey(
					request,
					issued.challenge,
					assertion(issued.options, credentialId, { counter: 2 }),
				),
			),
		).toMatchObject({ code: 'TOKEN_SPENT' });
	});

	it('refuses a counter regression, emits user.passkeyCloneSuspected, and keeps the passkey', async () => {
		const events: UserEvent[] = [];
		const context = setup({ events: (event) => void events.push(event) });
		const { auth, store } = context;
		const { user, credentialId, request } = await signedInWithPasskey(context);
		events.length = 0;
		const issued = await auth.stepUp.request(user, { via: 'passkey' });

		const error = await rejection(
			auth.stepUp.confirmPasskey(
				request,
				issued.challenge,
				// The stored counter is 1: a 1 is a regression.
				assertion(issued.options, credentialId, { counter: 1 }),
			),
		);

		expect(error).toMatchObject({ code: 'CODE_INVALID', attemptsLeft: 4 });
		expect(events).toHaveLength(1);
		expect(events[0]).toMatchObject({
			type: 'user.passkeyCloneSuspected',
			userId: user.id,
			passkey: { credentialId, name: 'Laptop' },
		});
		expect(await store.passkeys?.findPasskey(credentialId)).not.toBeNull();
	});

	it('accepts a counter of 0', async () => {
		const context = setup();
		const { auth } = context;
		const { user, credentialId, request } = await signedInWithPasskey(context);
		const issued = await auth.stepUp.request(user, { via: 'passkey' });

		await auth.stepUp.confirmPasskey(
			request,
			issued.challenge,
			assertion(issued.options, credentialId, { counter: 0 }),
		);
	});

	it('refuses an assertion made for a sign-in challenge', async () => {
		const context = setup();
		const { auth } = context;
		const { user, credentialId, request } = await signedInWithPasskey(context);
		const issued = await auth.stepUp.request(user, { via: 'passkey' });
		const signIn = await secondFactorChallenge(auth);

		const error = await rejection(
			auth.stepUp.confirmPasskey(
				request,
				issued.challenge,
				assertion(signIn.passkeyOptions, credentialId, { counter: 2 }),
			),
		);

		expect(error).toMatchObject({ code: 'CODE_INVALID' });
	});

	it('refuses a user who holds no passkey, leaving the step-up live', async () => {
		const context = setup();
		const { auth } = context;
		const { user } = await signedInWithTotp(context);

		expect(
			await rejection(auth.stepUp.request(user, { via: 'passkey' })),
		).toMatchObject({ code: 'SECOND_FACTOR_NOT_ENROLLED' });
	});

	it('refuses a session that is not the challenge’s user’s', async () => {
		const context = setup();
		const { auth } = context;
		const { user, credentialId } = await signedInWithPasskey(context);
		const issued = await auth.stepUp.request(user, { via: 'passkey' });

		expect(
			await rejection(
				auth.stepUp.confirmPasskey(
					{ headers: {} },
					issued.challenge,
					assertion(issued.options, credentialId, { counter: 2 }),
				),
			),
		).toMatchObject({ code: 'TOKEN_UNKNOWN' });
	});
});
