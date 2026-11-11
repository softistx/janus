import { describe, expect, it } from 'bun:test';
import { invite } from './invitations.fixtures';
import { setupTypes } from './invitations.types.fixtures';

const guardian = (email: string) => ({
	...invite(email),
	type: 'guardian',
});
const made = { email: 'grace@example.com', name: 'Grace H' };

describe('invitations.accept: a user type with no password', () => {
	it('makes a new user, proves their e-mail and signs them in, with the type on the invitation the hooks see', async () => {
		const seen: string[] = [];
		const { auth, created } = setupTypes({
			onAccepted: async ({ invitation, user }) => {
				seen.push(`${invitation.type}:${user.type}`);
			},
		});
		const issued = await auth.invitations.issue(guardian('grace@example.com'));

		const result = await auth.invitations.accept({ code: issued.code });

		if (result.status !== 'signedIn') throw new Error('expected a session');
		expect(result.user.type).toBe('guardian');
		expect(result.user.emailVerified).toBe(true);
		expect(result.invitation.type).toBe('guardian');
		expect(result.invitation.acceptedBy).toBe(result.user.id);
		expect(created).toEqual(['guardian']);
		expect(seen).toEqual(['guardian:guardian']);
	});

	it('ignores a password sent for it', async () => {
		const { auth } = setupTypes();
		const issued = await auth.invitations.issue(guardian('grace@example.com'));

		const result = await auth.invitations.accept({
			code: issued.code,
			password: 'ignored, and shorter than nothing',
		});

		if (result.status !== 'signedIn') throw new Error('expected a session');
		expect(result.user.hasPassword).toBe(false);
	});

	it('proves the e-mail of an account never proved, and signs it in', async () => {
		const { auth } = setupTypes();
		const { user } = await auth.guardian.findOrCreate(
			made.email,
			async () => made,
		);
		const issued = await auth.invitations.issue(guardian(made.email));

		const result = await auth.invitations.accept({ code: issued.code });

		if (result.status !== 'signedIn') throw new Error('expected a session');
		expect(result.user.id).toBe(user.id);
		expect(result.user.emailVerified).toBe(true);
	});

	it('leaves a proved account alone and answers signIn', async () => {
		const { auth } = setupTypes();
		const { user } = await auth.guardian.findOrCreate(
			made.email,
			async () => made,
		);
		await auth.guardian.verifyEmail.proveFirst(user);
		const issued = await auth.invitations.issue(guardian(made.email));

		const result = await auth.invitations.accept({ code: issued.code });

		if (result.status !== 'signIn') throw new Error('expected signIn');
		expect(result.user.id).toBe(user.id);
		expect(result.invitation.acceptedBy).toBe(user.id);
	});

	it('still asks a type with a password for one', async () => {
		const { auth } = setupTypes();
		const issued = await auth.invitations.issue({
			...invite('grace@example.com'),
			type: 'staff',
		});

		const result = await auth.invitations
			.accept({ code: issued.code })
			.catch((error: unknown) => error);

		expect((result as { code?: string }).code).toBe('PASSWORD_REQUIRED');
	});
});
