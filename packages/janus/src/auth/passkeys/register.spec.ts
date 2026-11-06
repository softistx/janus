import { describe, expect, it } from 'bun:test';
import { bearer, password } from '../../../test/auth';
import { answer, setup, signedInWithTotp } from '../../../test/passkeys';
import { rejection } from '../../../test/rejection';
import { PasskeyError, PasskeyLimitError } from '../../errors/janus-error';
import type { UserEvent } from '../events';

/** Options asked for, and the answer a browser would give. */
async function begin(
	context: ReturnType<typeof setup>,
	user: { readonly id: string },
	credentialId = 'cred-1',
) {
	const { challenge } = await context.auth.passkeys.registrationOptions(user);
	return { challenge, response: answer(challenge, credentialId) };
}

describe('passkeys.register', () => {
	it('stores the passkey under the user, named, and answers it without its key or counter', async () => {
		const context = setup();
		const { user, current } = await signedInWithTotp(context);
		const { challenge, response } = await begin(context, user);

		const passkey = await context.auth.passkeys.register(current, {
			challenge,
			response,
			name: '  Laptop ',
		});

		expect(passkey).toEqual({
			credentialId: 'cred-1',
			userId: user.id,
			name: 'Laptop',
			transports: ['internal'],
			aaguid: '00000000-0000-0000-0000-000000000000',
			backupEligible: true,
			backedUp: false,
			createdAt: context.clock.now(),
			lastUsedAt: null,
		});
		expect(passkey).not.toHaveProperty('publicKey');
		expect(passkey).not.toHaveProperty('counter');
		const stored = await context.store.passkeys?.findPasskey('cred-1');
		expect(stored).toMatchObject({
			userId: user.id,
			publicKey: 'key-of-cred-1',
			counter: 0,
			name: 'Laptop',
		});
	});

	it('hands the verifier the response as received and the challenge it made', async () => {
		const context = setup();
		const { user, current } = await signedInWithTotp(context);
		const { challenge, response } = await begin(context, user);

		await context.auth.passkeys.register(current, {
			challenge,
			response,
			name: 'Laptop',
		});

		expect(context.calls.verified).toEqual([
			{
				rp: expect.objectContaining({ rpId: 'example.test' }),
				response,
				expectedChallenge: challenge,
			},
		]);
	});

	it('spends the challenge: a replay is TOKEN_SPENT and stores nothing more', async () => {
		const context = setup();
		const { user, current } = await signedInWithTotp(context);
		const { challenge, response } = await begin(context, user);
		await context.auth.passkeys.register(current, {
			challenge,
			response,
			name: 'Laptop',
		});

		const replay = await rejection(
			context.auth.passkeys.register(current, {
				challenge,
				response: answer(challenge, 'cred-2'),
				name: 'Phone',
			}),
		);

		expect(replay).toMatchObject({ code: 'TOKEN_SPENT' });
		expect(await context.auth.passkeys.list(user)).toHaveLength(1);
	});

	it('refuses an unknown challenge, and one that lapsed', async () => {
		const context = setup();
		const { user, current } = await signedInWithTotp(context);
		const { challenge, response } = await begin(context, user);

		const unknown = await rejection(
			context.auth.passkeys.register(current, {
				challenge: 'nope',
				response,
				name: 'Laptop',
			}),
		);
		context.clock.advance(5 * 60_000);
		const lapsed = await rejection(
			context.auth.passkeys.register(current, {
				challenge,
				response,
				name: 'Laptop',
			}),
		);

		expect(unknown).toMatchObject({ code: 'TOKEN_UNKNOWN' });
		expect(lapsed).toMatchObject({ code: 'TOKEN_EXPIRED' });
		expect(context.calls.verified).toEqual([]);
	});

	it('refuses another user’s challenge as unknown', async () => {
		const context = setup();
		const { user } = await signedInWithTotp(context);
		const { challenge, response } = await begin(context, user);
		const { auth } = context;
		const { user: bob } = await auth.signUp({
			email: 'bob@example.test',
			name: 'Bob',
			password,
		});
		const signed = await auth.signIn({ email: bob.email, password });
		if (signed.status === 'secondFactor') throw new Error('unexpected');
		const bobSession = await auth.authenticate(bearer(signed.token));
		if (bobSession === null) throw new Error('expected a session');

		const refusal = await rejection(
			auth.passkeys.register(bobSession, {
				challenge,
				response,
				name: 'Stolen',
			}),
		);

		expect(refusal).toMatchObject({ code: 'TOKEN_UNKNOWN' });
		expect(context.calls.verified).toEqual([]);
	});

	it('refuses a response that does not verify with PASSKEY_INVALID and its reason, the challenge spent', async () => {
		const context = setup();
		const { user, current } = await signedInWithTotp(context);
		const { challenge } = await begin(context, user);

		const refusal = await rejection(
			context.auth.passkeys.register(current, {
				challenge,
				response: answer(challenge, 'cred-1', { refuse: 'origin' }),
				name: 'Laptop',
			}),
		);
		const retry = await rejection(
			context.auth.passkeys.register(current, {
				challenge,
				response: answer(challenge, 'cred-1'),
				name: 'Laptop',
			}),
		);

		expect(refusal).toBeInstanceOf(PasskeyError);
		expect(refusal).toMatchObject({
			code: 'PASSKEY_INVALID',
			reason: 'origin',
			userId: user.id,
		});
		expect(retry).toMatchObject({ code: 'TOKEN_SPENT' });
		expect(await context.auth.passkeys.list(user)).toEqual([]);
	});

	it('refuses a bad name before spending the challenge', async () => {
		const context = setup();
		const { user, current } = await signedInWithTotp(context);
		const { challenge, response } = await begin(context, user);

		for (const name of ['', '   ', 'x'.repeat(101), 'a\u0000b', 7]) {
			const refusal = await rejection(
				context.auth.passkeys.register(current, {
					challenge,
					response,
					name: name as string,
				}),
			);
			expect(refusal).toMatchObject({ code: 'PASSKEY_INVALID', field: 'name' });
		}
		const passkey = await context.auth.passkeys.register(current, {
			challenge,
			response,
			name: 'x'.repeat(100),
		});
		expect(passkey.name).toHaveLength(100);
	});

	it('refuses a credential another user holds with PASSKEY_TAKEN, and changes nothing', async () => {
		const context = setup();
		const { user, current } = await signedInWithTotp(context);
		const { challenge, response } = await begin(context, user);
		await context.store.passkeys?.insertPasskey({
			credentialId: 'cred-1',
			userId: '00000000-0000-7000-8000-000000000001',
			publicKey: 'theirs',
			counter: 3,
			transports: [],
			aaguid: '',
			backupEligible: false,
			backedUp: false,
			name: 'Theirs',
			createdAt: new Date(0),
			lastUsedAt: null,
		});

		const refusal = await rejection(
			context.auth.passkeys.register(current, {
				challenge,
				response,
				name: 'Laptop',
			}),
		);

		expect(refusal).toMatchObject({ code: 'PASSKEY_TAKEN', userId: user.id });
		expect(await context.store.passkeys?.findPasskey('cred-1')).toMatchObject({
			publicKey: 'theirs',
			name: 'Theirs',
		});
	});

	it('refuses the same credential registered twice by one user', async () => {
		const context = setup();
		const { user, current } = await signedInWithTotp(context);
		const first = await begin(context, user);
		await context.auth.passkeys.register(current, { ...first, name: 'One' });
		context.clock.advance(1_000);
		const second = await begin(context, user);

		const refusal = await rejection(
			context.auth.passkeys.register(current, { ...second, name: 'Two' }),
		);

		expect(refusal).toMatchObject({ code: 'PASSKEY_TAKEN' });
		expect((await context.auth.passkeys.list(user)).map((p) => p.name)).toEqual(
			['One'],
		);
	});

	it('is fresh: a session that proved who it is freshWithin ago is STEP_UP_REQUIRED, before anything is spent', async () => {
		const context = setup();
		const { user, current } = await signedInWithTotp(context);
		const { challenge, response } = await begin(context, user);

		context.clock.advance(10 * 60_000 - 1);
		// Fresh until the last millisecond…
		const stillFresh = await begin(context, user, 'cred-fresh');
		await context.auth.passkeys.register(current, {
			...stillFresh,
			name: 'Fresh',
		});
		context.clock.advance(1);
		const refusal = await rejection(
			context.auth.passkeys.register(current, {
				challenge,
				response,
				name: 'Laptop',
			}),
		);

		expect(refusal).toMatchObject({
			code: 'STEP_UP_REQUIRED',
			userId: user.id,
		});
		// The refusal came before the challenge was spent or the verifier asked.
		expect(context.calls.verified).toHaveLength(1);
	});

	it('honours passkeys.freshWithin', async () => {
		const context = setup({ freshWithin: '1h' });
		const { user, current } = await signedInWithTotp(context);
		context.clock.advance(30 * 60_000);
		const { challenge, response } = await begin(context, user);

		const passkey = await context.auth.passkeys.register(current, {
			challenge,
			response,
			name: 'Late',
		});

		expect(passkey.credentialId).toBe('cred-1');
	});

	it('refuses when the TOTP went inactive since the options were issued', async () => {
		const context = setup();
		const { user, current } = await signedInWithTotp(context);
		const { challenge, response } = await begin(context, user);
		await context.auth.secondFactor.disable(user);

		const refusal = await rejection(
			context.auth.passkeys.register(current, {
				challenge,
				response,
				name: 'Laptop',
			}),
		);

		expect(refusal).toMatchObject({ code: 'SECOND_FACTOR_NOT_ENROLLED' });
		expect(context.calls.verified).toEqual([]);
		expect(await context.store.passkeys?.listUserPasskeys(user.id)).toEqual([]);
	});

	it('does not let a verifier outage pass for a refusal: it propagates', async () => {
		const context = setup();
		const { user, current } = await signedInWithTotp(context);
		const { challenge, response } = await begin(context, user);
		context.verifier.verifyRegistration = async () => {
			throw new Error('library blew up');
		};

		const failure = await rejection(
			context.auth.passkeys.register(current, {
				challenge,
				response,
				name: 'Laptop',
			}),
		);

		expect(failure).toEqual(new Error('library blew up'));
	});
});

describe('passkeys.maxPerUser', () => {
	it('refuses at the cap with PASSKEY_LIMIT, before the challenge is spent', async () => {
		const context = setup({ maxPerUser: 2 });
		const { user, current } = await signedInWithTotp(context);
		for (const id of ['c1', 'c2']) {
			context.clock.advance(1_000);
			await context.auth.passkeys.register(current, {
				...(await begin(context, user, id)),
				name: id,
			});
		}
		const next = await begin(context, user, 'c3');

		const refusal = await rejection(
			context.auth.passkeys.register(current, { ...next, name: 'three' }),
		);

		expect(refusal).toBeInstanceOf(PasskeyLimitError);
		expect(refusal).toMatchObject({
			code: 'PASSKEY_LIMIT',
			maxActive: 2,
			userId: user.id,
		});
		expect(context.calls.verified).toHaveLength(2);
		// The challenge is still good once a passkey is removed.
		await context.auth.passkeys.remove(current, 'c1');
		const passkey = await context.auth.passkeys.register(current, {
			...next,
			name: 'three',
		});
		expect(passkey.credentialId).toBe('c3');
	});

	it('holds the cap against two registrations at 9: at most 10 stay, and one that withdrew is PASSKEY_LIMIT without an event', async () => {
		const received: UserEvent[] = [];
		const context = setup({ events: (event) => void received.push(event) });
		const { user, current } = await signedInWithTotp(context);
		for (let i = 0; i < 9; i += 1) {
			context.clock.advance(1_000);
			await context.auth.passkeys.register(current, {
				...(await begin(context, user, `c${i}`)),
				name: `n${i}`,
			});
		}
		const left = await begin(context, user, 'left');
		const right = await begin(context, user, 'right');
		const before = received.length;

		const outcomes = await Promise.allSettled([
			context.auth.passkeys.register(current, { ...left, name: 'left' }),
			context.auth.passkeys.register(current, { ...right, name: 'right' }),
		]);

		const kept = await context.auth.passkeys.list(user);
		expect(kept.length).toBeLessThanOrEqual(10);
		const refused = outcomes.filter((outcome) => outcome.status === 'rejected');
		expect(refused.length).toBeGreaterThanOrEqual(1);
		for (const outcome of refused) {
			expect(outcome.reason).toMatchObject({ code: 'PASSKEY_LIMIT' });
		}
		expect(
			received
				.slice(before)
				.filter((event) => event.type === 'user.passkeyAdded'),
		).toHaveLength(outcomes.length - refused.length);
		expect(kept).toHaveLength(9 + outcomes.length - refused.length);
	});

	it('is 10 by default', async () => {
		const context = setup();
		const { user, current } = await signedInWithTotp(context);
		for (let i = 0; i < 10; i += 1) {
			context.clock.advance(1_000);
			await context.auth.passkeys.register(current, {
				...(await begin(context, user, `c${i}`)),
				name: `n${i}`,
			});
		}

		const refusal = await rejection(
			context.auth.passkeys.register(current, {
				...(await begin(context, user, 'c10')),
				name: 'eleven',
			}),
		);

		expect(refusal).toMatchObject({ code: 'PASSKEY_LIMIT', maxActive: 10 });
	});
});

describe('passkeys.register racing a TOTP disable', () => {
	it('deletes the passkey it just inserted, refuses, and emits nothing', async () => {
		const received: UserEvent[] = [];
		const context = setup({ events: (event) => void received.push(event) });
		const { user, current } = await signedInWithTotp(context);
		const { challenge, response } = await begin(context, user);
		const verify = context.verifier.verifyRegistration;
		context.verifier.verifyRegistration = async (input) => {
			const verified = await verify(input);
			await context.auth.secondFactor.disable(user);
			return verified;
		};
		const before = received.length;

		const refusal = await rejection(
			context.auth.passkeys.register(current, {
				challenge,
				response,
				name: 'Laptop',
			}),
		);

		expect(refusal).toMatchObject({ code: 'SECOND_FACTOR_NOT_ENROLLED' });
		expect(await context.store.passkeys?.listUserPasskeys(user.id)).toEqual([]);
		expect(received.slice(before).map((event) => event.type)).toEqual([
			'user.secondFactorDisabled',
		]);
	});
});
