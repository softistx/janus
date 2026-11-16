import { describe, expect, it } from 'bun:test';
import { password } from '../../../test/auth';
import { rejection } from '../../../test/rejection';
import { InvitationInvalidError } from '../../errors/janus-error';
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
		expect(
			await reasonOf(auth.invitations.preview({ code: 'x'.repeat(43) })),
		).toBe('unknown');
	});

	it('says expired for a pending invitation past its lifetime, on accept and preview', async () => {
		const { auth, clock } = setup();
		const issued = await auth.invitations.issue(invite('a@example.com'));
		clock.advance(8 * DAY);

		expect(
			await reasonOf(auth.invitations.accept({ code: issued.code, password })),
		).toBe('expired');
		expect(
			await reasonOf(auth.invitations.preview({ code: issued.code })),
		).toBe('expired');
	});

	it('says accepted for a code already used', async () => {
		const { auth } = setup();
		const issued = await auth.invitations.issue(invite('a@example.com'));
		await auth.invitations.accept({ code: issued.code, password });

		expect(
			await reasonOf(auth.invitations.accept({ code: issued.code, password })),
		).toBe('accepted');
		expect(
			await reasonOf(auth.invitations.preview({ code: issued.code })),
		).toBe('accepted');
	});

	it('says revoked for a revoked invitation, even once lapsed', async () => {
		const { auth, clock } = setup();
		const issued = await auth.invitations.issue(invite('a@example.com'));
		await auth.invitations.revoke({ id: issued.invitation.id, scope: 'org-1' });

		expect(
			await reasonOf(auth.invitations.accept({ code: issued.code, password })),
		).toBe('revoked');
		clock.advance(8 * DAY);
		expect(
			await reasonOf(auth.invitations.preview({ code: issued.code })),
		).toBe('revoked');
	});
});
