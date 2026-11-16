import { describe, expect, it } from 'bun:test';
import { rejection } from '../../../test/rejection';
import { InvitationInvalidError } from '../../errors/janus-error';
import { createMemoryInvitations } from '../port/memory';
import { DAY, invite } from './invitations.fixtures';
import { setupTypes } from './invitations.types.fixtures';

describe('INVITATION_INVALID reason when the stored type is no longer configured', () => {
	it('answers unknown, not revoked or expired, on preview and accept', async () => {
		const store = createMemoryInvitations();
		const { auth: both } = setupTypes({ store });
		const revoked = await both.invitations.issue({
			...invite('a@example.com'),
			type: 'guardian',
		});
		await both.invitations.revoke({
			id: revoked.invitation.id,
			scope: 'org-1',
		});
		const lapsed = await both.invitations.issue({
			...invite('b@example.com'),
			type: 'guardian',
		});
		const { auth: staffOnly, clock } = setupTypes({ store, types: ['staff'] });
		clock.advance(8 * DAY);

		for (const issued of [revoked, lapsed]) {
			const previewed = await rejection(
				staffOnly.invitations.preview(issued.code),
			);
			const accepted = await rejection(
				staffOnly.invitations.accept({
					code: issued.code,
					password: 'p'.repeat(12),
				}),
			);
			for (const error of [previewed, accepted]) {
				expect(error).toBeInstanceOf(InvitationInvalidError);
				expect((error as InvitationInvalidError).reason).toBe('unknown');
			}
		}
	});
});
