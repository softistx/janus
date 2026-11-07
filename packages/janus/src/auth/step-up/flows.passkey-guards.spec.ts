import { describe, expect, it } from 'bun:test';
import { assertion, setup } from '../../../test/passkeys';
import { rejection } from '../../../test/rejection';
import { signedInWithPasskey } from './flows.fixtures';

describe('stepUp by passkey: what it must not touch or accept', () => {
	it('leaves the user’s app-code window intact after failed assertions', async () => {
		const context = setup();
		const { auth, codeOf } = context;
		const { user, credentialId, secret, request } =
			await signedInWithPasskey(context);
		// Six failures over two challenges: more than the app's window allows.
		for (let round = 0; round < 2; round += 1) {
			const issued = await auth.stepUp.request(user, { via: 'passkey' });
			for (let attempt = 0; attempt < 3; attempt += 1) {
				await rejection(
					auth.stepUp.confirmPasskey(
						request,
						issued.challenge,
						assertion(issued.options, credentialId, { refuse: 'signature' }),
					),
				);
			}
		}

		const byApp = await auth.stepUp.request(user);
		expect(byApp.via).toBe('secondFactor');
		const wrong = await rejection(
			auth.stepUp.confirm(request, byApp.challenge, '000000'),
		);
		// The window still holds all five guesses, minus this one.
		expect(wrong).toMatchObject({ code: 'CODE_INVALID', attemptsLeft: 4 });
		await auth.stepUp.confirm(request, byApp.challenge, codeOf(secret));
	});

	it('does not let a code confirm a passkey’s challenge', async () => {
		const context = setup();
		const { auth, codeOf } = context;
		const { user, secret, request } = await signedInWithPasskey(context);
		const issued = await auth.stepUp.request(user, { via: 'passkey' });

		expect(
			await rejection(
				auth.stepUp.confirm(request, issued.challenge, codeOf(secret)),
			),
		).toMatchObject({ code: 'TOKEN_UNKNOWN' });
	});

	it('does not let an assertion confirm the app’s or the e-mail’s challenge', async () => {
		const context = setup();
		const { auth } = context;
		const { user, credentialId, request } = await signedInWithPasskey(context);
		const byApp = await auth.stepUp.request(user);

		expect(
			await rejection(
				auth.stepUp.confirmPasskey(
					request,
					byApp.challenge,
					assertion({ challenge: 'x' }, credentialId, { counter: 2 }),
				),
			),
		).toMatchObject({ code: 'TOKEN_UNKNOWN' });
	});

	it('refuses once the second factor was removed since the request, and spends the challenge', async () => {
		const context = setup();
		const { auth } = context;
		const { user, credentialId, request } = await signedInWithPasskey(context);
		const issued = await auth.stepUp.request(user, { via: 'passkey' });
		await auth.secondFactor.disable(user);
		const answer = assertion(issued.options, credentialId, { counter: 2 });

		expect(
			await rejection(
				auth.stepUp.confirmPasskey(request, issued.challenge, answer),
			),
		).toMatchObject({ code: 'SECOND_FACTOR_NOT_ENROLLED' });
		expect(
			await rejection(
				auth.stepUp.confirmPasskey(request, issued.challenge, answer),
			),
		).toMatchObject({ code: 'TOKEN_SPENT' });
	});

	it('refuses another user’s credential as a wrong code', async () => {
		const context = setup();
		const { auth, store } = context;
		const { user, credentialId, request } = await signedInWithPasskey(context);
		const mine = await store.passkeys?.findPasskey(credentialId);
		if (mine === null || mine === undefined) throw new Error('no passkey');
		await store.passkeys?.insertPasskey({
			...mine,
			credentialId: 'theirs',
			userId: 'someone-else',
		});
		const issued = await auth.stepUp.request(user, { via: 'passkey' });

		expect(
			await rejection(
				auth.stepUp.confirmPasskey(
					request,
					issued.challenge,
					assertion(issued.options, 'theirs', { counter: 2 }),
				),
			),
		).toMatchObject({ code: 'CODE_INVALID', attemptsLeft: 4 });
	});

	it('refuses an assertion the authenticator did not verify when "required", like a bad one', async () => {
		const context = setup({ userVerification: 'required' });
		const { auth, store } = context;
		const { user, credentialId, request } = await signedInWithPasskey(context);
		const before = await store.passkeys?.findPasskey(credentialId);
		const issued = await auth.stepUp.request(user, { via: 'passkey' });

		expect(
			await rejection(
				auth.stepUp.confirmPasskey(
					request,
					issued.challenge,
					assertion(issued.options, credentialId, { userVerified: false }),
				),
			),
		).toMatchObject({ code: 'CODE_INVALID', attemptsLeft: 4 });
		expect(await store.passkeys?.findPasskey(credentialId)).toEqual(before);
	});
});
