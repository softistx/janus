import { describe, expect, it } from 'bun:test';
import { password } from '../../../test/auth';
import { rejection } from '../../../test/rejection';
import {
	InvitationInvalidError,
	PasswordRequiredError,
	UserInactiveError,
} from '../../errors/janus-error';
import { hashSecret } from '../secrets';
import { invite, setup } from './invitations.fixtures';

const chosen = 'a password of my own';

describe('invitations.accept: a new user', () => {
	it('creates, proves and signs in the invitee, and calls onAccepted once', async () => {
		const accepted: unknown[] = [];
		const { auth, store, events } = setup({
			onAccepted: async (call) => {
				accepted.push(call);
			},
		});
		const issued = await auth.invitations.issue(invite('grace@example.com'));

		const result = await auth.invitations.accept({
			code: issued.code,
			password: chosen,
		});

		if (result.status !== 'signedIn') throw new Error('expected a session');
		expect(result.user['email']).toBe('grace@example.com');
		expect(result.user['name']).toBe('Grace');
		expect(result.user.emailVerified).toBe(true);
		expect(result.invitation.status).toBe('accepted');
		expect(result.invitation.acceptedBy).toBe(result.user.id);
		expect(accepted).toHaveLength(1);
		expect(accepted[0]).toMatchObject({
			user: { id: result.user.id, type: 'user' },
			invitation: { id: issued.invitation.id, status: 'accepted' },
		});
		const signedIn = await auth.signIn({
			email: 'grace@example.com',
			password: chosen,
		});
		expect(signedIn.status).toBe('signedIn');
		const stored = await store.findInvitation(issued.invitation.id);
		expect(stored?.status).toBe('accepted');
		expect(stored?.acceptedBy).toBe(result.user.id);
		expect(events.at(-1)?.type).toBe('invitation.accepted');
		expect(JSON.stringify(events)).not.toContain('grace@example.com');
	});

	it('gives the same invitation no second acceptance', async () => {
		const { auth } = setup();
		const issued = await auth.invitations.issue(invite('grace@example.com'));
		await auth.invitations.accept({ code: issued.code, password: chosen });

		const again = await rejection(
			auth.invitations.accept({ code: issued.code, password: chosen }),
		);

		expect(again).toBeInstanceOf(InvitationInvalidError);
	});

	it('refuses without a password, writes nothing and leaves the invitation pending', async () => {
		const accepted: unknown[] = [];
		const { auth, store } = setup({
			onAccepted: async (call) => {
				accepted.push(call);
			},
		});
		const issued = await auth.invitations.issue(invite('grace@example.com'));

		const error = await rejection(
			auth.invitations.accept({ code: issued.code }),
		);

		expect(error).toBeInstanceOf(PasswordRequiredError);
		expect((error as PasswordRequiredError).code).toBe('PASSWORD_REQUIRED');
		expect(accepted).toHaveLength(0);
		expect(await auth.findByLogin('grace@example.com')).toBeNull();
		const stored = await store.findInvitation(issued.invitation.id);
		expect(stored?.status).toBe('pending');
		expect(stored?.acceptedAt).toBeNull();
		// And it still accepts, with one.
		const result = await auth.invitations.accept({
			code: issued.code,
			password: chosen,
		});
		expect(result.status).toBe('signedIn');
	});

	it('treats an empty or non-string password as absent', async () => {
		const { auth } = setup();
		const issued = await auth.invitations.issue(invite('grace@example.com'));

		for (const bad of ['', 7, null]) {
			const error = await rejection(
				auth.invitations.accept({ code: issued.code, password: bad as never }),
			);
			expect(error).toBeInstanceOf(PasswordRequiredError);
		}
	});

	it('answers newDevice and a deviceToken when a device is given', async () => {
		const { auth } = setup({ devices: true });
		const issued = await auth.invitations.issue(invite('grace@example.com'));

		const result = await auth.invitations.accept({
			code: issued.code,
			password: chosen,
			device: null,
		});

		if (result.status !== 'signedIn') throw new Error('expected a session');
		expect(result.newDevice).toBe(true);
		expect(typeof result.deviceToken).toBe('string');
	});

	it('refuses a device on an instance without devices before claiming anything', async () => {
		const { auth } = setup();
		const issued = await auth.invitations.issue(invite('grace@example.com'));

		const error = await rejection(
			auth.invitations.accept({ code: issued.code, password, device: null }),
		);

		// No `devices` on this instance: a wiring mistake, found before the claim.
		expect(error).toBeInstanceOf(TypeError);
		expect((await auth.invitations.preview(issued.code)).id).toBe(
			issued.invitation.id,
		);
	});
});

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

describe('invitations.accept: the stored code', () => {
	it('keeps the hash of the code that was accepted, never the code', async () => {
		const { auth, store } = setup();
		const issued = await auth.invitations.issue(invite('a@example.com'));
		await auth.invitations.accept({ code: issued.code, password });

		const stored = await store.findInvitation(issued.invitation.id);
		expect(stored?.codeHash).toBe(hashSecret(issued.code));
		expect(JSON.stringify(stored)).not.toContain(issued.code);
	});
});
