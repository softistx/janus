import { describe, expect, it } from 'bun:test';
import { password, signUpProved } from '../../../test/auth';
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
		const { user: bob } = await signUpProved(context.auth, {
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
