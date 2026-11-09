import { describe, expect, it } from 'bun:test';
import { password } from '../../../test/auth';
import { rejection } from '../../../test/rejection';
import { StoreFailure } from '../../errors/janus-error';
import { createMemoryInvitations, createMemoryStores } from '../port/memory';
import type { InvitationStore } from '../port/types';
import { codeAt, fromBase32, stepAt } from '../totp';
import { invite, setup } from './invitations.fixtures';

const chosen = 'a password of my own';

describe('invitations.accept: a failure releases the claim', () => {
	it('puts the invitation back to pending when onAccepted throws, and surfaces the error', async () => {
		let calls = 0;
		const { auth, store } = setup({
			onAccepted: async () => {
				calls += 1;
				if (calls === 1) throw new Error('scope is full');
			},
		});
		const issued = await auth.invitations.issue(invite('a@example.com'));

		const error = await rejection(
			auth.invitations.accept({ code: issued.code, password }),
		);

		expect((error as Error).message).toBe('scope is full');
		const stored = await store.findInvitation(issued.invitation.id);
		expect(stored?.status).toBe('pending');
		expect(stored?.acceptedBy).toBeNull();
		expect(stored?.acceptedAt).toBeNull();
		// The retry finds the user the first try made, already proved: they sign
		// in themselves, with the password they gave the first time.
		const result = await auth.invitations.accept({ code: issued.code });
		expect(result.status).toBe('signIn');
		expect(calls).toBe(2);
		expect(
			(await auth.signIn({ email: 'a@example.com', password })).status,
		).toBe('signedIn');
	});

	it('sets the password on the retry when setPassword failed after the e-mail was proved', async () => {
		const stores = createMemoryStores();
		let failures = 1;
		const users = {
			...stores.users,
			updateUser: async (
				...args: Parameters<typeof stores.users.updateUser>
			) => {
				const patch = args[1] as { password?: unknown };
				if (patch.password != null && failures > 0) {
					failures -= 1;
					throw new StoreFailure('down', { operation: 'updateUser' });
				}
				return stores.users.updateUser(...args);
			},
		};
		const { auth, store } = setup({ stores: { ...stores, users } });
		const issued = await auth.invitations.issue(invite('a@example.com'));

		await rejection(auth.invitations.accept({ code: issued.code, password }));
		expect((await store.findInvitation(issued.invitation.id))?.status).toBe(
			'pending',
		);
		// The user is proved and holds no password: the state a retry must repair.
		const stranded = await auth.findByLogin('a@example.com');
		expect(stranded?.emailVerified).toBe(true);
		expect(stranded?.hasPassword).toBe(false);

		const result = await auth.invitations.accept({
			code: issued.code,
			password,
		});

		expect(result.status).toBe('signedIn');
		expect(
			(await auth.signIn({ email: 'a@example.com', password })).status,
		).toBe('signedIn');
	});

	it('refuses a short password before any user is made, with the claim released', async () => {
		const { auth, store } = setup();
		const issued = await auth.invitations.issue(invite('a@example.com'));

		const error = await rejection(
			auth.invitations.accept({ code: issued.code, password: 'short' }),
		);

		expect((error as { code?: string }).code).toBe('PASSWORD_TOO_SHORT');
		expect(await auth.findByLogin('a@example.com')).toBeNull();
		expect((await store.findInvitation(issued.invitation.id))?.status).toBe(
			'pending',
		);
	});

	it('releases when create describes another address', async () => {
		const { auth, store } = setup({
			create: (invitation) => ({
				email: 'other@example.com',
				name: invitation.name,
			}),
		});
		const issued = await auth.invitations.issue(invite('a@example.com'));

		const error = await rejection(
			auth.invitations.accept({ code: issued.code, password }),
		);

		expect((error as { code?: string }).code).toBe('USER_INVALID');
		expect((await store.findInvitation(issued.invitation.id))?.status).toBe(
			'pending',
		);
	});

	it('does not release once onAccepted returned: the invitation stays accepted', async () => {
		const { auth, store } = setup();
		const issued = await auth.invitations.issue(invite('a@example.com'));
		const result = await auth.invitations.accept({
			code: issued.code,
			password,
		});

		expect(result.status).toBe('signedIn');
		expect((await store.findInvitation(issued.invitation.id))?.status).toBe(
			'accepted',
		);
	});

	it('warns and surfaces the first error when the release itself fails', async () => {
		const real = createMemoryInvitations();
		let seen = 0;
		const store: InvitationStore = {
			...real,
			updateInvitation: async (id, version, patch) => {
				if (patch.status === 'pending') {
					seen += 1;
					throw new StoreFailure('down', { operation: 'updateInvitation' });
				}
				return real.updateInvitation(id, version, patch);
			},
		};
		const { auth } = setup({
			store,
			onAccepted: async () => {
				throw new Error('scope is full');
			},
		});
		const issued = await auth.invitations.issue(invite('a@example.com'));
		const warnings: string[] = [];
		const listener = (warning: Error & { code?: string }) => {
			if (warning.code === 'JANUS_INVITATION_RELEASE_FAILED')
				warnings.push(warning.message);
		};
		process.on('warning', listener);

		const error = await rejection(
			auth.invitations.accept({ code: issued.code, password }),
		);
		await new Promise((resolve) => setImmediate(resolve));
		process.off('warning', listener);

		expect((error as Error).message).toBe('scope is full');
		expect(seen).toBe(1);
		expect(warnings).toHaveLength(1);
		expect(warnings[0]).not.toContain('a@example.com');
	});
});

describe('invitations.accept: what is not released', () => {
	it('keeps the invitation accepted when the sign-in fails after onAccepted, with no warning', async () => {
		const stores = createMemoryStores();
		const sessions = {
			...stores.sessions,
			insertSession: async () => {
				throw new StoreFailure('down', { operation: 'insertSession' });
			},
		};
		const { auth, store } = setup({ stores: { ...stores, sessions } });
		const issued = await auth.invitations.issue(invite('a@example.com'));
		const warnings: string[] = [];
		const listener = (warning: Error & { code?: string }) => {
			if (warning.code === 'JANUS_INVITATION_RELEASE_FAILED')
				warnings.push(warning.message);
		};
		process.on('warning', listener);

		const error = await rejection(
			auth.invitations.accept({ code: issued.code, password }),
		);
		await new Promise((resolve) => setImmediate(resolve));
		process.off('warning', listener);

		expect(error).toBeInstanceOf(Error);
		expect((await store.findInvitation(issued.invitation.id))?.status).toBe(
			'accepted',
		);
		expect(warnings).toHaveLength(0);
	});

	it('leaves an invitation revoked inside onAccepted revoked when onAccepted throws, with no warning', async () => {
		const store = createMemoryInvitations();
		const { auth } = setup({
			store,
			onAccepted: async ({ invitation }) => {
				const held = await store.findInvitation(invitation.id);
				if (held === null) throw new Error('gone');
				await store.updateInvitation(held.id, held.version, {
					updatedAt: new Date(),
					status: 'revoked',
					revokedAt: new Date(),
				});
				throw new Error('scope is full');
			},
		});
		const issued = await auth.invitations.issue(invite('a@example.com'));
		const warnings: string[] = [];
		const listener = (warning: Error & { code?: string }) => {
			if (warning.code === 'JANUS_INVITATION_RELEASE_FAILED')
				warnings.push(warning.message);
		};
		process.on('warning', listener);

		const error = await rejection(
			auth.invitations.accept({ code: issued.code, password }),
		);
		await new Promise((resolve) => setImmediate(resolve));
		process.off('warning', listener);

		expect((error as Error).message).toBe('scope is full');
		expect((await store.findInvitation(issued.invitation.id))?.status).toBe(
			'revoked',
		);
		expect(warnings).toHaveLength(0);
	});
});

describe('invitations.accept: the second factor', () => {
	it('leaves a proved user with a second factor alone: signIn, factor intact', async () => {
		const { auth, clock } = setup({ secondFactor: true });
		const { user } = await auth.signUp({
			email: 'grace@example.com',
			name: 'Grace H',
			password,
		});
		await auth.verifyEmail.proveFirst(user);
		await auth.setPassword(user, password);
		const { secret } = await auth.secondFactor.enroll(user);
		await auth.secondFactor.activate(
			user,
			codeAt(fromBase32(secret), stepAt(clock.now())),
		);
		const issued = await auth.invitations.issue(invite('grace@example.com'));

		const result = await auth.invitations.accept({ code: issued.code });

		expect(result.status).toBe('signIn');
		expect((await auth.get(user.id)).hasSecondFactor).toBe(true);
	});
});

describe('invitations.accept: an unproved user with a second factor', () => {
	it('drops the factor with the e-mail proof and signs in with a session', async () => {
		const { auth, clock } = setup({ secondFactor: true });
		const { user } = await auth.signUp({
			email: 'grace@example.com',
			name: 'Grace H',
			password,
		});
		const { secret } = await auth.secondFactor.enroll(user);
		await auth.secondFactor.activate(
			user,
			codeAt(fromBase32(secret), stepAt(clock.now())),
		);
		const issued = await auth.invitations.issue(invite('grace@example.com'));

		const result = await auth.invitations.accept({
			code: issued.code,
			password: chosen,
		});

		expect(result.status).toBe('signedIn');
		expect((await auth.get(user.id)).hasSecondFactor).toBe(false);
	});
});
