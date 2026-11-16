import { describe, expect, it } from 'bun:test';
import { password } from '../../../test/auth';
import { rejection } from '../../../test/rejection';
import {
	InvitationInvalidError,
	StoreConflict,
} from '../../errors/janus-error';
import { createMemoryInvitations } from '../port/memory';
import type { InvitationStore } from '../port/types';
import { DAY, invite, setup } from './invitations.fixtures';

describe('INVITATION_INVALID names why a code was refused', () => {
	const reasonOf = async (promise: Promise<unknown>) => {
		const error = await rejection(promise);
		expect(error).toBeInstanceOf(InvitationInvalidError);
		expect((error as InvitationInvalidError).code).toBe('INVITATION_INVALID');
		expect((error as InvitationInvalidError).field).toBe('code');
		return (error as InvitationInvalidError).reason;
	};

	it('says unknown for a code nothing names, malformed or not', async () => {
		const { auth } = setup();
		expect(
			await reasonOf(
				auth.invitations.accept({ code: 'x'.repeat(43), password }),
			),
		).toBe('unknown');
		expect(
			await reasonOf(auth.invitations.accept({ code: 'nope', password })),
		).toBe('unknown');
		expect(await reasonOf(auth.invitations.preview('x'.repeat(43)))).toBe(
			'unknown',
		);
	});

	it('says expired for a pending invitation past its lifetime, on accept and preview', async () => {
		const { auth, clock } = setup();
		const issued = await auth.invitations.issue(invite('a@example.com'));
		clock.advance(8 * DAY);

		expect(
			await reasonOf(auth.invitations.accept({ code: issued.code, password })),
		).toBe('expired');
		expect(await reasonOf(auth.invitations.preview(issued.code))).toBe(
			'expired',
		);
	});

	it('says accepted for a code already used', async () => {
		const { auth } = setup();
		const issued = await auth.invitations.issue(invite('a@example.com'));
		await auth.invitations.accept({ code: issued.code, password });

		expect(
			await reasonOf(auth.invitations.accept({ code: issued.code, password })),
		).toBe('accepted');
		expect(await reasonOf(auth.invitations.preview(issued.code))).toBe(
			'accepted',
		);
	});

	it('says revoked for a revoked invitation, even once lapsed', async () => {
		const { auth, clock } = setup();
		const issued = await auth.invitations.issue(invite('a@example.com'));
		await auth.invitations.revoke({ id: issued.invitation.id, scope: 'org-1' });

		expect(
			await reasonOf(auth.invitations.accept({ code: issued.code, password })),
		).toBe('revoked');
		clock.advance(8 * DAY);
		expect(await reasonOf(auth.invitations.preview(issued.code))).toBe(
			'revoked',
		);
	});

	it('keeps a deactivated user and a version that moved at unknown, so no account shows', async () => {
		const real = createMemoryInvitations();
		const store: InvitationStore = {
			...real,
			updateInvitation: async (id, version, patch) => {
				if (patch.acceptedBy != null) {
					throw new StoreConflict('version', 'moved', {
						operation: 'updateInvitation',
					});
				}
				return real.updateInvitation(id, version, patch);
			},
		};
		const { auth } = setup({ store });
		const lost = await auth.invitations.issue(invite('a@example.com'));
		expect(
			await reasonOf(auth.invitations.accept({ code: lost.code, password })),
		).toBe('unknown');

		const plain = setup();
		const { user } = await plain.auth.signUp({
			email: 'grace@example.com',
			name: 'Grace H',
			password,
		});
		await plain.auth.setActive(user, false);
		const issued = await plain.auth.invitations.issue(
			invite('grace@example.com'),
		);
		expect(
			await reasonOf(
				plain.auth.invitations.accept({ code: issued.code, password }),
			),
		).toBe('unknown');
	});
});
