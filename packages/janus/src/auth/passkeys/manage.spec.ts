import { describe, expect, it } from 'bun:test';
import { bearer, password } from '../../../test/auth';
import { answer, setup, signedInWithTotp } from '../../../test/passkeys';
import { rejection } from '../../../test/rejection';
import type { UserEvent } from '../events';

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
		const { user: bob } = await context.auth.signUp({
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
		const { user: bob } = await context.auth.signUp({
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
		const { user: bob } = await context.auth.signUp({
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

describe('passkey events', () => {
	it('reports user.passkeyAdded and user.passkeyRemoved, naming the user and the passkey', async () => {
		const received: UserEvent[] = [];
		const context = setup({ events: (event) => void received.push(event) });
		const session = await signedInWithTotp(context);
		const before = received.length;

		await registered(context, session, 'cred-1', 'Laptop');
		await context.auth.passkeys.rename(session.user, 'cred-1', 'Renamed');
		await context.auth.passkeys.remove(session.current, 'cred-1');
		await context.auth.passkeys.remove(session.current, 'cred-1');

		const events = received.slice(before);
		expect(events.map((event) => event.type)).toEqual([
			'user.passkeyAdded',
			'user.passkeyRemoved',
		]);
		expect(events[0]).toEqual({
			id: expect.any(String),
			type: 'user.passkeyAdded',
			occurredAt: context.clock.now(),
			userId: session.user.id,
			userType: 'user',
			passkey: { credentialId: 'cred-1', name: 'Laptop' },
		});
		// Removed under the name it had then, after the rename.
		expect(events[1]?.passkey).toEqual({
			credentialId: 'cred-1',
			name: 'Renamed',
		});
	});

	it('reports nothing for a registration refused', async () => {
		const received: UserEvent[] = [];
		const context = setup({ events: (event) => void received.push(event) });
		const session = await signedInWithTotp(context);
		const before = received.length;
		const { challenge } = await context.auth.passkeys.registrationOptions(
			session.user,
		);

		await rejection(
			context.auth.passkeys.register(session.current, {
				challenge,
				response: answer(challenge, 'cred-1', { refuse: 'signature' }),
				name: 'Laptop',
			}),
		);

		expect(received.slice(before)).toEqual([]);
	});
});

describe('disabling the TOTP', () => {
	it('deletes every passkey and reports one user.passkeyRemoved each', async () => {
		const received: UserEvent[] = [];
		const context = setup({ events: (event) => void received.push(event) });
		const session = await signedInWithTotp(context);
		await registered(context, session, 'cred-1', 'Laptop');
		context.clock.advance(1_000);
		await registered(context, session, 'cred-2', 'Phone');
		const before = received.length;

		await context.auth.secondFactor.disable(session.user);

		expect(await context.auth.passkeys.list(session.user)).toEqual([]);
		const events = received.slice(before);
		expect(events.map((event) => event.type)).toEqual([
			'user.secondFactorDisabled',
			'user.passkeyRemoved',
			'user.passkeyRemoved',
		]);
		expect(events.slice(1).map((event) => event.passkey)).toEqual([
			{ credentialId: 'cred-1', name: 'Laptop' },
			{ credentialId: 'cred-2', name: 'Phone' },
		]);
	});

	it('leaves another user’s passkeys and reports nothing for a user without', async () => {
		const received: UserEvent[] = [];
		const context = setup({ events: (event) => void received.push(event) });
		const session = await signedInWithTotp(context);
		const { user: bob } = await context.auth.signUp({
			email: 'bob@example.test',
			name: 'Bob',
			password,
		});
		await registered(context, session, 'cred-1', 'Laptop');
		const before = received.length;

		await context.auth.secondFactor.disable(bob);

		expect(await context.auth.passkeys.list(session.user)).toHaveLength(1);
		expect(received.slice(before)).toEqual([]);
	});
});
