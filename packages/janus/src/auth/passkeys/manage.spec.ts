import { describe, expect, it } from 'bun:test';
import { bearer, password, signUpProved } from '../../../test/auth';
import { answer, setup, signedInWithTotp } from '../../../test/passkeys';
import { rejection } from '../../../test/rejection';

async function registered(
	context: ReturnType<typeof setup>,
	session: Awaited<ReturnType<typeof signedInWithTotp>>,
	credentialId: string,
	name: string,
) {
	const { challenge } = await context.auth.passkeys.registrationOptions(
		session.user,
	);
	return context.auth.passkeys.register(session.current, {
		challenge,
		response: answer(challenge, credentialId),
		name,
	});
}

describe('passkeys.list', () => {
	it('answers the user’s passkeys, oldest first, and none for a user without', async () => {
		const context = setup();
		const session = await signedInWithTotp(context);
		expect(await context.auth.passkeys.list(session.user)).toEqual([]);

		await registered(context, session, 'cred-b', 'Second');
		context.clock.advance(1_000);
		await registered(context, session, 'cred-a', 'First?');

		const listed = await context.auth.passkeys.list(session.user);
		expect(listed.map((p) => p.credentialId)).toEqual(['cred-b', 'cred-a']);
		expect(listed[0]).not.toHaveProperty('publicKey');
		expect(listed[0]).not.toHaveProperty('counter');
	});

	it('does not list another user’s passkeys', async () => {
		const context = setup();
		const session = await signedInWithTotp(context);
		await registered(context, session, 'cred-1', 'Laptop');
		const { user: bob } = await signUpProved(context.auth, {
			email: 'bob@example.test',
			name: 'Bob',
			password,
		});

		expect(await context.auth.passkeys.list(bob)).toEqual([]);
	});

	it('refuses an unknown user with NOT_FOUND', async () => {
		const { auth } = setup();

		expect(await rejection(auth.passkeys.list('nope'))).toMatchObject({
			code: 'NOT_FOUND',
		});
	});
});

describe('passkeys.rename', () => {
	it('renames the user’s own passkey, trimmed', async () => {
		const context = setup();
		const session = await signedInWithTotp(context);
		await registered(context, session, 'cred-1', 'Laptop');

		const done = await context.auth.passkeys.rename(
			session.user,
			'cred-1',
			' Work laptop ',
		);

		expect(done).toBe(true);
		expect((await context.auth.passkeys.list(session.user))[0]?.name).toBe(
			'Work laptop',
		);
	});

	it('answers false for a passkey that is not theirs or not there, changing nothing', async () => {
		const context = setup();
		const session = await signedInWithTotp(context);
		await registered(context, session, 'cred-1', 'Laptop');
		const { user: bob } = await signUpProved(context.auth, {
			email: 'bob@example.test',
			name: 'Bob',
			password,
		});

		expect(await context.auth.passkeys.rename(bob, 'cred-1', 'Mine')).toBe(
			false,
		);
		expect(await context.auth.passkeys.rename(session.user, 'zzz', 'X')).toBe(
			false,
		);
		expect((await context.auth.passkeys.list(session.user))[0]?.name).toBe(
			'Laptop',
		);
	});

	it('refuses a bad name with PASSKEY_INVALID', async () => {
		const context = setup();
		const session = await signedInWithTotp(context);
		await registered(context, session, 'cred-1', 'Laptop');

		for (const name of ['', '  ', 'x'.repeat(101)]) {
			expect(
				await rejection(
					context.auth.passkeys.rename(session.user, 'cred-1', name),
				),
			).toMatchObject({ code: 'PASSKEY_INVALID', field: 'name' });
		}
	});
});

describe('passkeys.remove', () => {
	it('deletes the session user’s passkey, once', async () => {
		const context = setup();
		const session = await signedInWithTotp(context);
		await registered(context, session, 'cred-1', 'Laptop');

		const first = await context.auth.passkeys.remove(session.current, 'cred-1');
		const again = await context.auth.passkeys.remove(session.current, 'cred-1');

		expect([first, again]).toEqual([true, false]);
		expect(await context.auth.passkeys.list(session.user)).toEqual([]);
	});

	it('leaves another user’s passkey untouched and answers false', async () => {
		const context = setup();
		const session = await signedInWithTotp(context);
		await registered(context, session, 'cred-1', 'Laptop');
		const { user: bob } = await signUpProved(context.auth, {
			email: 'bob@example.test',
			name: 'Bob',
			password,
		});
		const signed = await context.auth.signIn({
			email: 'bob@example.test',
			password,
		});
		if (signed.status === 'secondFactor') throw new Error('unexpected');
		const bobSession = await context.auth.authenticate(bearer(signed.token));
		if (bobSession === null) throw new Error('expected a session');

		expect(await context.auth.passkeys.remove(bobSession, 'cred-1')).toBe(
			false,
		);
		expect(await context.auth.passkeys.list(session.user)).toHaveLength(1);
		void bob;
	});

	it('is fresh: STEP_UP_REQUIRED past freshWithin, the passkey kept', async () => {
		const context = setup();
		const session = await signedInWithTotp(context);
		await registered(context, session, 'cred-1', 'Laptop');
		context.clock.advance(10 * 60_000);

		const refusal = await rejection(
			context.auth.passkeys.remove(session.current, 'cred-1'),
		);

		expect(refusal).toMatchObject({ code: 'STEP_UP_REQUIRED' });
		expect(await context.auth.passkeys.list(session.user)).toHaveLength(1);
	});
});
