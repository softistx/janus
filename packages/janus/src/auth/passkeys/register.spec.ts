import { describe, expect, it } from 'bun:test';
import { bearer, password, signUpProved } from '../../../test/auth';
import { answer, begin, setup, signedInWithTotp } from '../../../test/passkeys';
import { rejection } from '../../../test/rejection';
import { PasskeyError } from '../../errors/janus-error';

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
		const { user: bob } = await signUpProved(auth, {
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
});
