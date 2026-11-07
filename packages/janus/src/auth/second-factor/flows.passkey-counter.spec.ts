import { describe, expect, it } from 'bun:test';
import {
	assertion,
	secondFactorChallenge,
	setup,
	withPasskey,
} from '../../../test/passkeys';
import { rejection } from '../../../test/rejection';
import type { UserEvent } from '../events';

/** Signs in with the passkey once, reporting `counter`; answers the passkey as stored after. */
async function use(
	context: ReturnType<typeof setup>,
	credentialId: string,
	counter: number | undefined,
) {
	const issued = await secondFactorChallenge(context.auth);
	await context.auth.secondFactor.confirmPasskey(
		issued.challenge,
		assertion(
			issued.passkeyOptions,
			credentialId,
			counter === undefined ? {} : { counter },
		),
	);
	return context.store.passkeys?.findPasskey(credentialId);
}

describe('the counter policy of a passkey sign-in', () => {
	it('accepts a counter that moved forward, and stores it', async () => {
		const context = setup();
		const { credentialId } = await withPasskey(context);

		expect((await use(context, credentialId, 5))?.counter).toBe(5);
		expect((await use(context, credentialId, 6))?.counter).toBe(6);
	});

	it('accepts a counter of 0 from an authenticator that has none, over and over', async () => {
		const context = setup();
		const { credentialId } = await withPasskey(context);

		expect((await use(context, credentialId, 0))?.counter).toBe(0);
		expect((await use(context, credentialId, 0))?.counter).toBe(0);
	});

	it('accepts an assertion counter of 0 after a counted history, and keeps the stored counter', async () => {
		const context = setup();
		const { credentialId } = await withPasskey(context);
		await use(context, credentialId, 9);

		expect((await use(context, credentialId, 0))?.counter).toBe(9);
	});

	it('refuses a counter that did not move forward, emits user.passkeyCloneSuspected and keeps the passkey active', async () => {
		const events: UserEvent[] = [];
		const context = setup({ events: (event) => void events.push(event) });
		const { auth, store } = context;
		const { credentialId, user } = await withPasskey(context);
		await use(context, credentialId, 5);
		events.length = 0;

		for (const regressed of [5, 3]) {
			const issued = await secondFactorChallenge(auth);
			const error = await rejection(
				auth.secondFactor.confirmPasskey(
					issued.challenge,
					assertion(issued.passkeyOptions, credentialId, {
						counter: regressed,
					}),
				),
			);
			expect(error).toMatchObject({ code: 'CODE_INVALID', attemptsLeft: 4 });
		}

		expect(events.map((event) => event.type)).toEqual([
			'user.passkeyCloneSuspected',
			'user.passkeyCloneSuspected',
		]);
		expect(events[0]).toMatchObject({
			userId: user.id,
			passkey: { credentialId, name: 'Laptop' },
		});
		// Stays active, and unchanged; the next honest use still signs in.
		expect((await store.passkeys?.findPasskey(credentialId))?.counter).toBe(5);
		expect((await use(context, credentialId, 6))?.counter).toBe(6);
	});

	it('emits the event too when the verifier itself reports the regression', async () => {
		const events: UserEvent[] = [];
		const context = setup({ events: (event) => void events.push(event) });
		const { auth } = context;
		const { credentialId } = await withPasskey(context);
		events.length = 0;
		const issued = await secondFactorChallenge(auth);

		const error = await rejection(
			auth.secondFactor.confirmPasskey(
				issued.challenge,
				assertion(issued.passkeyOptions, credentialId, {
					refuse: 'counterRegression',
				}),
			),
		);

		expect(error).toMatchObject({ code: 'CODE_INVALID' });
		expect(events.map((event) => event.type)).toEqual([
			'user.passkeyCloneSuspected',
		]);
	});

	it('lets only one of two assertions on the same counter through', async () => {
		const context = setup();
		const { auth } = context;
		const { credentialId } = await withPasskey(context);
		await use(context, credentialId, 5);
		const first = await secondFactorChallenge(auth);
		const second = await secondFactorChallenge(auth);

		const settled = await Promise.allSettled([
			auth.secondFactor.confirmPasskey(
				first.challenge,
				assertion(first.passkeyOptions, credentialId, { counter: 6 }),
			),
			auth.secondFactor.confirmPasskey(
				second.challenge,
				assertion(second.passkeyOptions, credentialId, { counter: 6 }),
			),
		]);

		expect(settled.filter((one) => one.status === 'fulfilled')).toHaveLength(1);
	});
});
