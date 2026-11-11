import { describe, expect, it } from 'bun:test';
import { password } from '../../../test/auth';
import { rejection } from '../../../test/rejection';
import {
	InvitationInvalidError,
	InvitationRefusedError,
} from '../../errors/janus-error';
import { codeAt, fromBase32, stepAt } from '../totp';
import { DAY, invite, setup } from './invitations.fixtures';

describe('invitations.beforeAccept', () => {
	it('refuses before anything is written, and the invitation can be accepted later', async () => {
		let refuse = true;
		let accepted = 0;
		const seen: unknown[] = [];
		const { auth, store, events } = setup({
			beforeAccept: (accepting) => {
				seen.push(accepting);
				return !refuse;
			},
			onAccepted: async () => {
				accepted += 1;
			},
		});
		const issued = await auth.invitations.issue(invite('a@example.com'));

		const error = await rejection(
			auth.invitations.accept({ code: issued.code, password }),
		);

		expect(error).toBeInstanceOf(InvitationRefusedError);
		expect((error as InvitationRefusedError).code).toBe('INVITATION_REFUSED');
		const stored = await store.findInvitation(issued.invitation.id);
		expect(stored?.status).toBe('pending');
		expect(stored?.acceptedAt).toBeNull();
		expect(stored?.acceptedBy).toBeNull();
		expect(await auth.findByLogin('a@example.com')).toBeNull();
		expect(accepted).toBe(0);
		expect(events.map((event) => event.type)).not.toContain(
			'invitation.accepted',
		);
		expect(seen).toEqual([
			{
				invitation: expect.objectContaining({ email: 'a@example.com' }),
				user: null,
			},
		]);

		refuse = false;
		const result = await auth.invitations.accept({
			code: issued.code,
			password,
		});
		expect(result.status).toBe('signedIn');
		expect(accepted).toBe(1);
	});

	it('lets the acceptance go on unchanged when it returns nothing', async () => {
		const order: string[] = [];
		const { auth } = setup({
			beforeAccept: async () => {
				order.push('before');
				return true;
			},
			onAccepted: async () => {
				order.push('after');
			},
		});
		const issued = await auth.invitations.issue(invite('a@example.com'));

		const result = await auth.invitations.accept({
			code: issued.code,
			password,
		});

		expect(result.status).toBe('signedIn');
		expect(order).toEqual(['before', 'after']);
	});

	it('propagates a failure of the hook and writes nothing', async () => {
		const { auth, store } = setup({
			beforeAccept: async () => {
				throw new Error('directory down');
			},
		});
		const issued = await auth.invitations.issue(invite('a@example.com'));

		const error = await rejection(
			auth.invitations.accept({ code: issued.code, password }),
		);

		expect((error as Error).message).toBe('directory down');
		const stored = await store.findInvitation(issued.invitation.id);
		expect(stored?.status).toBe('pending');
		expect(stored?.acceptedAt).toBeNull();
		expect(await auth.findByLogin('a@example.com')).toBeNull();
	});

	it('gives the existing user, and a refusal leaves them as they are', async () => {
		const seen: unknown[] = [];
		const { auth, store } = setup({
			beforeAccept: (accepting) => {
				seen.push(accepting.user);
				return false;
			},
		});
		const { user } = await auth.signUp({
			email: 'grace@example.com',
			name: 'Grace H',
			password: 'squatter password',
		});
		const issued = await auth.invitations.issue(invite('grace@example.com'));

		const error = await rejection(
			auth.invitations.accept({ code: issued.code, password }),
		);

		expect(error).toBeInstanceOf(InvitationRefusedError);
		expect(seen).toEqual([{ id: user.id, type: user.type }]);
		const after = await auth.findByLogin('grace@example.com');
		expect(after?.emailVerified).toBe(false);
		expect((await store.findInvitation(issued.invitation.id))?.status).toBe(
			'pending',
		);
		expect(
			(
				await auth.signIn({
					email: 'grace@example.com',
					password: 'squatter password',
				})
			).status,
		).toBe('signedIn');
	});

	it('does not run for a code that names no pending invitation', async () => {
		let calls = 0;
		const { auth } = setup({
			beforeAccept: () => {
				calls += 1;
				return true;
			},
		});

		await rejection(
			auth.invitations.accept({ code: 'x'.repeat(43), password }),
		);

		expect(calls).toBe(0);
	});

	it('does not run for a lapsed or a revoked code', async () => {
		let calls = 0;
		const { auth, clock } = setup({
			beforeAccept: () => {
				calls += 1;
				return true;
			},
		});
		const lapsed = await auth.invitations.issue(invite('a@example.com'));
		const revoked = await auth.invitations.issue(invite('b@example.com'));
		await auth.invitations.revoke({
			id: revoked.invitation.id,
			scope: 'org-1',
		});
		clock.advance(8 * DAY);

		await rejection(auth.invitations.accept({ code: lapsed.code, password }));
		await rejection(auth.invitations.accept({ code: revoked.code, password }));

		expect(calls).toBe(0);
	});

	it('answers INVITATION_INVALID for a deactivated user, without calling the hook', async () => {
		let calls = 0;
		const { auth } = setup({
			beforeAccept: () => {
				calls += 1;
				return true;
			},
		});
		const { user } = await auth.signUp({
			email: 'grace@example.com',
			name: 'Grace H',
			password,
		});
		await auth.setActive(user, false);
		const issued = await auth.invitations.issue(invite('grace@example.com'));

		const error = await rejection(
			auth.invitations.accept({ code: issued.code, password }),
		);

		expect(error).toBeInstanceOf(InvitationInvalidError);
		expect(calls).toBe(0);
	});

	it('refuses a proved user with a second factor, leaving the factor alone', async () => {
		const { auth, clock } = setup({
			secondFactor: true,
			beforeAccept: () => false,
		});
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

		const error = await rejection(
			auth.invitations.accept({ code: issued.code }),
		);

		expect(error).toBeInstanceOf(InvitationRefusedError);
		expect((await auth.get(user.id)).hasSecondFactor).toBe(true);
	});
});
