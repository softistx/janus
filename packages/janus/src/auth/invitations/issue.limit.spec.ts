import { describe, expect, it } from 'bun:test';
import { rejection } from '../../../test/rejection';
import { InvitationLimitError } from '../../errors/janus-error';
import { DAY, invite, setup } from './invitations.fixtures';

describe('invitations.issue', () => {
	describe('maxPending', () => {
		it('refuses past the limit with INVITATION_LIMIT and the limit, writing nothing', async () => {
			const { auth, events } = setup({ maxPending: 2 });
			await auth.invitations.issue(invite('a@example.com'));
			await auth.invitations.issue(invite('b@example.com'));

			const error = await rejection(
				auth.invitations.issue(invite('c@example.com')),
			);

			expect(error).toBeInstanceOf(InvitationLimitError);
			expect((error as InvitationLimitError).code).toBe('INVITATION_LIMIT');
			expect((error as InvitationLimitError).maxActive).toBe(2);
			expect((await auth.invitations.list('org-1')).items).toHaveLength(2);
			expect(events).toHaveLength(2);
		});

		it('counts per scope, and not the lapsed, the revoked or the accepted', async () => {
			const { auth, clock } = setup({ maxPending: 1 });
			const first = await auth.invitations.issue(invite('a@example.com'));
			await auth.invitations.issue(invite('a@example.com', 'org-2'));
			await auth.invitations.revoke({
				id: first.invitation.id,
				scope: 'org-1',
			});
			await auth.invitations.issue(invite('b@example.com'));
			clock.advance(8 * DAY);

			const { invitation } = await auth.invitations.issue(
				invite('c@example.com'),
			);

			expect(invitation.status).toBe('pending');
		});

		it('lets the address that holds a place take it again at the limit', async () => {
			const { auth } = setup({ maxPending: 1 });
			const first = await auth.invitations.issue(invite('a@example.com'));

			const second = await auth.invitations.issue(invite('a@example.com'));

			expect(second.invitation.id).not.toBe(first.invitation.id);
		});

		it('lets a lapsed address take its place again at the limit', async () => {
			const { auth, clock } = setup({ maxPending: 1 });
			await auth.invitations.issue(invite('a@example.com'));
			clock.advance(8 * DAY);

			const second = await auth.invitations.issue(invite('a@example.com'));

			expect(second.invitation.status).toBe('pending');
		});

		it('keeps the old invitation when a full scope refuses another address', async () => {
			const { auth } = setup({ maxPending: 1 });
			await auth.invitations.issue(invite('a@example.com'));

			await rejection(auth.invitations.issue(invite('b@example.com')));

			expect(
				(await auth.invitations.list('org-1', { status: 'pending' })).items.map(
					(item) => item.email,
				),
			).toEqual(['a@example.com']);
		});
	});
});
