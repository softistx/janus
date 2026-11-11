import { describe, expect, it } from 'bun:test';
import { rejection } from '../../../test/rejection';
import { InvitationInvalidError } from '../../errors/janus-error';
import { invite, inviter, setup } from './invitations.fixtures';

describe('invitations.issue', () => {
	describe('inputs', () => {
		const cases: [string, Record<string, unknown>, string][] = [
			['scope', { scope: '' }, 'scope'],
			['scope', { scope: 3 }, 'scope'],
			['email', { email: 'nobody' }, 'email'],
			['email', { email: 'a@b@c' }, 'email'],
			['email', { email: '@example.com' }, 'email'],
			['email', { email: 'a@' }, 'email'],
			['email', { email: undefined }, 'email'],
			['name', { name: '   ' }, 'name'],
			['name', { name: 'x'.repeat(101) }, 'name'],
			['role', { role: '' }, 'role'],
			['locale', { locale: '' }, 'locale'],
			['locale', { locale: 4 }, 'locale'],
			['invitedBy', { invitedBy: 'nobody' }, 'invitedBy'],
			['invitedBy', { invitedBy: undefined }, 'invitedBy'],
			['scope', { scope: 'a\u0000b' }, 'scope'],
		];

		it.each(cases)(
			'refuses a bad %s with INVITATION_INVALID and writes nothing',
			async (_name, patch, field) => {
				const { auth, store } = setup();

				const error = await rejection(
					auth.invitations.issue({
						...invite('a@example.com'),
						...patch,
					} as never),
				);

				expect(error).toBeInstanceOf(InvitationInvalidError);
				expect((error as InvitationInvalidError).code).toBe(
					'INVITATION_INVALID',
				);
				expect((error as InvitationInvalidError).field).toBe(field as never);
				expect(
					(
						await store.listScopeInvitations('org-1', {
							status: null,
							first: 10,
							after: null,
						})
					).items,
				).toEqual([]);
			},
		);

		it('accepts a user as the inviter', async () => {
			const { auth } = setup();

			const { invitation } = await auth.invitations.issue({
				...invite('a@example.com'),
				invitedBy: { id: inviter },
			});

			expect(invitation.invitedBy).toBe(inviter);
		});
		it('accepts null as the inviter: the system issued it', async () => {
			const { auth, store, events } = setup();

			const { invitation, code } = await auth.invitations.issue({
				...invite('a@example.com'),
				invitedBy: null,
			});

			expect(invitation.invitedBy).toBeNull();
			expect((await store.findInvitation(invitation.id))?.invitedBy).toBeNull();
			expect(events.map((event) => event.invitedBy)).toEqual([null]);
			const listed = await auth.invitations.list(invitation.scope);
			expect(listed.items.map((item) => item.invitedBy)).toEqual([null]);

			const accepted = await auth.invitations.accept({
				code,
				password: 'a password of my own',
			});
			if (accepted.status !== 'signedIn') throw new Error('expected a session');
			expect(accepted.invitation.invitedBy).toBeNull();
			expect(events.at(-1)?.invitedBy).toBeNull();
		});

		it('still refuses an omitted inviter: a system issue says null', async () => {
			const { auth } = setup();
			const { invitedBy: _omitted, ...withoutInviter } =
				invite('a@example.com');

			const error = await rejection(
				auth.invitations.issue(withoutInviter as never),
			);

			expect(error).toBeInstanceOf(InvitationInvalidError);
			expect((error as InvitationInvalidError).field).toBe('invitedBy');
		});
	});
});
