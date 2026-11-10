import { describe, expect, it } from 'bun:test';
import { password } from '../../../test/auth';
import { rejection } from '../../../test/rejection';
import {
	InvitationInvalidError,
	PasswordRequiredError,
	UserInactiveError,
} from '../../errors/janus-error';
import { invite, setup } from './invitations.fixtures';

const chosen = 'a password of my own';
describe('invitations.accept: a user who exists', () => {
	it('signs nobody in when the e-mail is proved, ignores the password and calls onAccepted', async () => {
		const accepted: unknown[] = [];
		const { auth } = setup({
			onAccepted: async (call) => {
				accepted.push(call);
			},
		});
		const { user } = await auth.signUp({
			email: 'grace@example.com',
			name: 'Grace H',
			password,
		});
		await auth.verifyEmail.proveFirst(user);
		await auth.setPassword(user, password);
		const issued = await auth.invitations.issue(invite('grace@example.com'));

		const result = await auth.invitations.accept({
			code: issued.code,
			password: chosen,
		});

		if (result.status !== 'signIn') throw new Error('expected signIn');
		expect(result.user.id).toBe(user.id);
		expect(result.invitation.acceptedBy).toBe(user.id);
		expect(accepted).toHaveLength(1);
		// Their own password still works; the one given did not replace it.
		expect(
			(await auth.signIn({ email: 'grace@example.com', password })).status,
		).toBe('signedIn');
		expect(
			await rejection(
				auth.signIn({ email: 'grace@example.com', password: chosen }),
			),
		).toBeDefined();
	});

	it('accepts a proved user who holds no password without one, answering signIn', async () => {
		const { auth } = setup();
		const { user } = await auth.signUp({
			email: 'grace@example.com',
			name: 'Grace H',
			password,
		});
		await auth.verifyEmail.proveFirst(user);
		const issued = await auth.invitations.issue(invite('grace@example.com'));

		const result = await auth.invitations.accept({ code: issued.code });

		expect(result.status).toBe('signIn');
	});

	it('proves an e-mail never proved, replaces the password and signs in', async () => {
		const { auth } = setup();
		const { user } = await auth.signUp({
			email: 'grace@example.com',
			name: 'Grace H',
			password: 'squatter password',
		});
		const issued = await auth.invitations.issue(invite('grace@example.com'));

		const result = await auth.invitations.accept({
			code: issued.code,
			password: chosen,
		});

		if (result.status !== 'signedIn') throw new Error('expected a session');
		expect(result.user.id).toBe(user.id);
		expect(result.user.emailVerified).toBe(true);
		expect(
			await rejection(
				auth.signIn({
					email: 'grace@example.com',
					password: 'squatter password',
				}),
			),
		).toBeDefined();
		expect(
			(await auth.signIn({ email: 'grace@example.com', password: chosen }))
				.status,
		).toBe('signedIn');
	});

	it('asks for a password when the e-mail was never proved, and changes nothing', async () => {
		const { auth, store } = setup();
		await auth.signUp({
			email: 'grace@example.com',
			name: 'Grace H',
			password: 'squatter password',
		});
		const issued = await auth.invitations.issue(invite('grace@example.com'));

		const error = await rejection(
			auth.invitations.accept({ code: issued.code }),
		);

		expect(error).toBeInstanceOf(PasswordRequiredError);
		expect(
			(
				await auth.signIn({
					email: 'grace@example.com',
					password: 'squatter password',
				})
			).status,
		).toBe('signedIn');
		expect((await store.findInvitation(issued.invitation.id))?.status).toBe(
			'pending',
		);
	});

	it('refuses an inactive user and releases the claim', async () => {
		const { auth, store } = setup();
		const { user } = await auth.signUp({
			email: 'grace@example.com',
			name: 'Grace H',
			password,
		});
		await auth.verifyEmail.proveFirst(user);
		await auth.setActive(user, false);
		const issued = await auth.invitations.issue(invite('grace@example.com'));

		const error = await rejection(
			auth.invitations.accept({ code: issued.code, password: chosen }),
		);

		expect(error).toBeInstanceOf(InvitationInvalidError);
		expect(error).not.toBeInstanceOf(UserInactiveError);
		expect((await store.findInvitation(issued.invitation.id))?.status).toBe(
			'pending',
		);
	});
});
