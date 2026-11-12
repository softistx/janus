import { describe, expect, it } from 'bun:test';
import { ada, bearer, password, signUpProved } from '../../../test/auth';
import {
	answer,
	begin,
	assertion as fakeAssertion,
	setup,
	signedInWithTotp,
} from '../../../test/passkeys';
import { rejection } from '../../../test/rejection';
import type { UserEvent } from '../events';

type Context = ReturnType<typeof setup>;

/** The user handle of the last user a passkey was registered for: what the browser returns. */
let handle = '';
function rememberHandle(userId: string): void {
	handle = Buffer.from(userId, 'utf8').toString('base64url');
}

/** An assertion as a browser gives it for a discoverable credential: with its user handle. */
const assertion: typeof fakeAssertion = (options, id, extra) => ({
	...fakeAssertion(options, id, extra),
	response: { userHandle: handle },
});

/** Ada signed in with no TOTP, holding the fresh session a registration needs. */
async function signedInWithoutTotp(context: Context, verified = true) {
	const { auth } = context;
	const created = await signUpProved(auth, { ...ada, password });
	if (verified) {
		await auth.verifyEmail.confirm(
			(await auth.verifyEmail.send(created.user)).token,
		);
	}
	const signed = await auth.signIn({ email: ada.email, password });
	if (signed.status === 'secondFactor') throw new Error('unexpected challenge');
	const current = await auth.authenticate(bearer(signed.token));
	if (current === null) throw new Error('expected a session');
	return { user: signed.user, current };
}

/** Ada with no TOTP and one first-factor passkey. */
async function withFirstFactorPasskey(context: Context, id = 'cred-1') {
	const base = await signedInWithoutTotp(context);
	const { challenge } = await context.auth.passkeys.registrationOptions(
		base.user,
	);
	await context.auth.passkeys.register(base.current, {
		challenge,
		response: answer(challenge, id),
		name: 'Laptop',
	});
	rememberHandle(base.user.id);
	return { ...base, credentialId: id };
}

describe('passkeys as a first factor: registering', () => {
	it('registers a passkey for a user with no TOTP, asking for a discoverable credential', async () => {
		const context = setup({ firstFactor: true });
		const { user } = await signedInWithoutTotp(context);

		const { challenge } = await context.auth.passkeys.registrationOptions(user);

		expect(context.calls.options.at(-1)).toMatchObject({
			discoverable: true,
		});
		expect(challenge).not.toBe('');
		const { credentialId } = await withFirstFactorPasskey(
			setup({ firstFactor: true }),
		);
		expect(credentialId).toBe('cred-1');
	});

	it('keeps the second-factor-only default: no TOTP is SECOND_FACTOR_NOT_ENROLLED, and the options ask for nothing more', async () => {
		const context = setup();
		const { user } = await signedInWithoutTotp(context);

		const refusal = await rejection(
			context.auth.passkeys.registrationOptions(user),
		);

		expect(refusal).toMatchObject({ code: 'SECOND_FACTOR_NOT_ENROLLED' });
		const withTotp = setup();
		const base = await signedInWithTotp(withTotp);
		await begin(withTotp, base.user);
		expect(withTotp.calls.options.at(-1)).not.toHaveProperty('discoverable');
	});
});

describe('passkeys.signInOptions and passkeys.signIn', () => {
	it('opens a session from the passkey alone, authenticated now, with the sign-in count and the TOTP untouched', async () => {
		const context = setup({ firstFactor: true });
		const { user } = await withFirstFactorPasskey(context);
		context.clock.advance(60_000);

		const { options, challenge } = await context.auth.passkeys.signInOptions();
		const signed = await context.auth.passkeys.signIn(
			challenge,
			assertion(options, 'cred-1'),
		);

		expect(signed.status).toBe('signedIn');
		expect(signed.user.id).toBe(user.id);
		expect(signed.session.authenticatedAt).toEqual(context.clock.now());
		expect(
			await context.auth.authenticate(bearer(signed.token)),
		).not.toBeNull();
		// The browser is told to verify the user and to offer any passkey.
		expect(context.calls.assertionOptions.at(-1)).toMatchObject({
			allow: [],
			rp: { userVerification: 'required' },
		});
		const stored = await context.store.passkeys?.findPasskey('cred-1');
		expect(stored).toMatchObject({
			counter: 1,
			lastUsedAt: context.clock.now(),
		});
	});

	it('registers and signs in with a passkey when janus() has no secondFactor at all', async () => {
		const context = setup({ firstFactor: true, totp: false });
		const { user } = await withFirstFactorPasskey(context);

		const { options, challenge } = await context.auth.passkeys.signInOptions();
		const signed = await context.auth.passkeys.signIn(
			challenge,
			assertion(options, 'cred-1'),
		);

		expect(signed.status).toBe('signedIn');
		expect(signed.user.id).toBe(user.id);
	});

	it('does not ask a TOTP code of a user who holds one', async () => {
		const context = setup({ firstFactor: true });
		const base = await signedInWithTotp(context);
		rememberHandle(base.user.id);
		const { challenge: registration } =
			await context.auth.passkeys.registrationOptions(base.user);
		await context.auth.passkeys.register(base.current, {
			challenge: registration,
			response: answer(registration, 'cred-1'),
			name: 'Laptop',
		});

		const { options, challenge } = await context.auth.passkeys.signInOptions();
		const signed = await context.auth.passkeys.signIn(
			challenge,
			assertion(options, 'cred-1'),
		);

		expect(signed.status).toBe('signedIn');
	});

	it('is a TypeError without passkeys.firstFactor, before anything is spent', async () => {
		const context = setup();

		const options = await rejection(context.auth.passkeys.signInOptions());
		const signIn = await rejection(
			context.auth.passkeys.signIn('challenge', { id: 'cred-1' }),
		);

		expect(options).toBeInstanceOf(TypeError);
		expect((options as TypeError).message).toContain('passkeys.firstFactor');
		expect(signIn).toBeInstanceOf(TypeError);
	});

	it('spends the challenge: a replay is TOKEN_SPENT, and a failed attempt spends it too', async () => {
		const context = setup({ firstFactor: true });
		await withFirstFactorPasskey(context);
		const first = await context.auth.passkeys.signInOptions();
		await context.auth.passkeys.signIn(
			first.challenge,
			assertion(first.options, 'cred-1'),
		);
		const replay = await rejection(
			context.auth.passkeys.signIn(
				first.challenge,
				assertion(first.options, 'cred-1', { counter: 9 }),
			),
		);
		expect(replay).toMatchObject({ code: 'TOKEN_SPENT' });

		const second = await context.auth.passkeys.signInOptions();
		const wrong = await rejection(
			context.auth.passkeys.signIn(second.challenge, { id: 'nobody' }),
		);
		expect(wrong).toMatchObject({
			code: 'CREDENTIALS_INVALID',
			reason: 'passkey',
		});
		const retried = await rejection(
			context.auth.passkeys.signIn(
				second.challenge,
				assertion(second.options, 'cred-1'),
			),
		);
		expect(retried).toMatchObject({ code: 'TOKEN_SPENT' });
	});

	it('refuses an unknown challenge, a missing one, and a registration challenge', async () => {
		const context = setup({ firstFactor: true });
		const { user } = await withFirstFactorPasskey(context);
		const { options } = await context.auth.passkeys.signInOptions();
		const { challenge: registration } =
			await context.auth.passkeys.registrationOptions(user);

		for (const challenge of ['unknown', '', registration]) {
			const refusal = await rejection(
				context.auth.passkeys.signIn(
					challenge,
					assertion(options, 'cred-1', { challenge: registration }),
				),
			);
			expect(refusal).toMatchObject({ code: expect.stringMatching(/^TOKEN_/) });
		}
		// A sign-in's challenge registers nothing.
		const { challenge } = await context.auth.passkeys.signInOptions();
		const base = await signedInWithoutTotp(setup({ firstFactor: true }));
		const stolen = await rejection(
			context.auth.passkeys.register(base.current, {
				challenge,
				response: answer(challenge, 'cred-2'),
				name: 'Phone',
			}),
		);
		expect(stolen).toMatchObject({ code: expect.stringMatching(/^TOKEN_/) });
	});

	it('refuses an unknown credential and a malformed response alike', async () => {
		const context = setup({ firstFactor: true });
		await withFirstFactorPasskey(context);
		for (const response of [
			{ id: 'nobody', challenge: 'x' },
			null,
			'cred-1',
			{},
		]) {
			const { challenge } = await context.auth.passkeys.signInOptions();
			const refusal = await rejection(
				context.auth.passkeys.signIn(challenge, response),
			);
			expect(refusal).toMatchObject({
				code: 'CREDENTIALS_INVALID',
				reason: 'passkey',
			});
		}
	});

	it('scopes credentials to the store: a passkey of another store is unknown here', async () => {
		const a = setup({ firstFactor: true });
		const b = setup({ firstFactor: true });
		await withFirstFactorPasskey(a);

		const { options, challenge } = await b.auth.passkeys.signInOptions();
		const refusal = await rejection(
			b.auth.passkeys.signIn(challenge, assertion(options, 'cred-1')),
		);

		expect(refusal).toMatchObject({
			code: 'CREDENTIALS_INVALID',
			reason: 'passkey',
		});
	});

	it('refuses a response that does not verify, or that did not verify the user', async () => {
		const context = setup({ firstFactor: true });
		await withFirstFactorPasskey(context);
		for (const extra of [
			{ refuse: 'origin' as const },
			{ refuse: 'rpId' as const },
			{ userVerified: false },
			{ challenge: 'another' },
		]) {
			const { options, challenge } =
				await context.auth.passkeys.signInOptions();
			const refusal = await rejection(
				context.auth.passkeys.signIn(
					challenge,
					assertion(options, 'cred-1', extra),
				),
			);
			expect(refusal).toMatchObject({
				code: 'CREDENTIALS_INVALID',
				reason: 'passkey',
			});
		}
		expect(await context.store.passkeys?.findPasskey('cred-1')).toMatchObject({
			counter: 0,
		});
	});

	it('refuses a user handle that is not the credential owner, and a counter that went back, emitting a clone suspicion', async () => {
		const events: UserEvent[] = [];
		const context = setup({
			firstFactor: true,
			events: (event) => {
				events.push(event);
			},
		});
		await withFirstFactorPasskey(context);

		const first = await context.auth.passkeys.signInOptions();
		const handle = await rejection(
			context.auth.passkeys.signIn(first.challenge, {
				...assertion(first.options, 'cred-1'),
				response: { userHandle: 'b3RoZXI' },
			}),
		);
		expect(handle).toMatchObject({
			code: 'CREDENTIALS_INVALID',
			reason: 'passkey',
		});

		const ok = await context.auth.passkeys.signInOptions();
		await context.auth.passkeys.signIn(
			ok.challenge,
			assertion(ok.options, 'cred-1', { counter: 5 }),
		);
		const back = await context.auth.passkeys.signInOptions();
		const regression = await rejection(
			context.auth.passkeys.signIn(
				back.challenge,
				assertion(back.options, 'cred-1', { counter: 3 }),
			),
		);
		expect(regression).toMatchObject({
			code: 'CREDENTIALS_INVALID',
			reason: 'passkey',
		});
		expect(
			events.filter((event) => event.type === 'user.passkeyCloneSuspected'),
		).toHaveLength(1);
	});

	it('refuses an inactive user only once the assertion verified, and records no use', async () => {
		const context = setup({ firstFactor: true });
		const { user } = await withFirstFactorPasskey(context);
		await context.auth.setActive(user, false);

		const bad = await context.auth.passkeys.signInOptions();
		const unknown = await rejection(
			context.auth.passkeys.signIn(
				bad.challenge,
				assertion(bad.options, 'cred-1', { refuse: 'signature' }),
			),
		);
		expect(unknown).toMatchObject({ code: 'CREDENTIALS_INVALID' });

		const good = await context.auth.passkeys.signInOptions();
		const refusal = await rejection(
			context.auth.passkeys.signIn(
				good.challenge,
				assertion(good.options, 'cred-1'),
			),
		);
		expect(refusal).toMatchObject({ code: 'USER_INACTIVE' });
		expect(await context.store.passkeys?.findPasskey('cred-1')).toMatchObject({
			counter: 0,
			lastUsedAt: null,
		});
	});
});

describe('disabling the TOTP with passkeys as a first factor', () => {
	it('keeps the passkeys, and emits no passkeyRemoved', async () => {
		const events: UserEvent[] = [];
		const context = setup({
			firstFactor: true,
			events: (event) => {
				events.push(event);
			},
		});
		const base = await signedInWithTotp(context);
		rememberHandle(base.user.id);
		const { challenge } = await context.auth.passkeys.registrationOptions(
			base.user,
		);
		await context.auth.passkeys.register(base.current, {
			challenge,
			response: answer(challenge, 'cred-1'),
			name: 'Laptop',
		});

		await context.auth.secondFactor.disable(base.user);

		expect(await context.auth.passkeys.list(base.user)).toHaveLength(1);
		expect(events.some((event) => event.type === 'user.passkeyRemoved')).toBe(
			false,
		);
		const next = await context.auth.passkeys.signInOptions();
		const signed = await context.auth.passkeys.signIn(
			next.challenge,
			assertion(next.options, 'cred-1'),
		);
		expect(signed.status).toBe('signedIn');
	});

	it('still deletes them by default', async () => {
		const context = setup();
		const base = await signedInWithTotp(context);
		rememberHandle(base.user.id);
		const { challenge } = await context.auth.passkeys.registrationOptions(
			base.user,
		);
		await context.auth.passkeys.register(base.current, {
			challenge,
			response: answer(challenge, 'cred-1'),
			name: 'Laptop',
		});

		await context.auth.secondFactor.disable(base.user);

		expect(await context.auth.passkeys.list(base.user)).toEqual([]);
	});
});
