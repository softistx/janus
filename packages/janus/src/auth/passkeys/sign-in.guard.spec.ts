import { describe, expect, it } from 'bun:test';
import { ada, bearer, password, signUpProved } from '../../../test/auth';
import {
	answer,
	assertion as fakeAssertion,
	setup,
} from '../../../test/passkeys';
import { rejection } from '../../../test/rejection';

/** Ada with no TOTP and one first-factor passkey, and the assertion a browser gives. */
async function held() {
	const context = setup({ firstFactor: true });
	const { auth } = context;
	const created = await signUpProved(auth, { ...ada, password });
	await auth.verifyEmail.confirm(
		(await auth.verifyEmail.send(created.user)).token,
	);
	const signed = await auth.signIn({ email: ada.email, password });
	if (signed.status === 'secondFactor') throw new Error('unexpected challenge');
	const current = await auth.authenticate(bearer(signed.token));
	if (current === null) throw new Error('expected a session');
	const { challenge } = await auth.passkeys.registrationOptions(signed.user);
	await auth.passkeys.register(current, {
		challenge,
		response: answer(challenge, 'cred-1'),
		name: 'Laptop',
	});
	const handle = Buffer.from(signed.user.id, 'utf8').toString('base64url');
	const next = async () => {
		const options = await auth.passkeys.signInOptions();
		return {
			challenge: options.challenge,
			response: {
				...fakeAssertion(options.options, 'cred-1'),
				response: { userHandle: handle },
			},
		};
	};
	return { context, user: signed.user, next };
}

describe('passkeys.signIn: the guard option', () => {
	it('receives the verified user and lets the sign-in through', async () => {
		const { context, user, next } = await held();
		const seen: string[] = [];
		const { challenge, response } = await next();

		const done = await context.auth.passkeys.signIn(challenge, response, {
			guard: (who) => {
				seen.push(who.id);
			},
		});

		expect(seen).toEqual([user.id]);
		expect(done.user.id).toBe(user.id);
		expect(done.token).not.toBe('');
	});

	it('refuses with what it throws, before any session opens and before the use is recorded', async () => {
		const { context, user, next } = await held();
		const before = (await context.auth.sessions.list(user)).length;
		const { challenge, response } = await next();
		const policy = new Error('sso only');

		const refusal = await rejection(
			context.auth.passkeys.signIn(challenge, response, {
				guard: async () => {
					throw policy;
				},
			}),
		);

		expect(refusal).toBe(policy);
		expect((await context.auth.sessions.list(user)).length).toBe(before);
		const [passkey] = await context.auth.passkeys.list(user);
		expect(passkey?.lastUsedAt).toBeNull();
	});

	it('is not reached by a visitor whose assertion does not verify', async () => {
		const { context, next } = await held();
		const { challenge } = await next();
		let called = false;

		const refusal = await rejection(
			context.auth.passkeys.signIn(
				challenge,
				{ id: 'cred-unknown' },
				{
					guard: () => {
						called = true;
					},
				},
			),
		);

		expect(refusal).toMatchObject({ code: 'CREDENTIALS_INVALID' });
		expect(called).toBe(false);
	});

	it('is not reached when the assertion of a held credential does not verify', async () => {
		const { context, next } = await held();
		const { challenge, response } = await next();
		let called = false;

		const refusal = await rejection(
			context.auth.passkeys.signIn(
				challenge,
				{ ...response, challenge: 'another-challenge' },
				{
					guard: () => {
						called = true;
					},
				},
			),
		);

		expect(refusal).toMatchObject({ code: 'CREDENTIALS_INVALID' });
		expect(called).toBe(false);
	});

	it('is not reached by an inactive user: USER_INACTIVE comes first', async () => {
		const { context, user, next } = await held();
		await context.auth.setActive(user, false);
		const { challenge, response } = await next();
		let called = false;

		const refusal = await rejection(
			context.auth.passkeys.signIn(challenge, response, {
				guard: () => {
					called = true;
				},
			}),
		);

		expect(refusal).toMatchObject({ code: 'USER_INACTIVE' });
		expect(called).toBe(false);
	});

	it('is a TypeError when it is not a function, before the challenge is spent', async () => {
		const { context, next } = await held();
		const { challenge, response } = await next();

		const refusal = await rejection(
			context.auth.passkeys.signIn(challenge, response, {
				guard: 'no' as never,
			}),
		);

		expect(refusal).toBeInstanceOf(TypeError);
		const done = await context.auth.passkeys.signIn(challenge, response);
		expect(done.status).toBe('signedIn');
	});
});
