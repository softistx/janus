import { describe, expect, it } from 'bun:test';
import { password } from '../../../test/auth';
import { rejection } from '../../../test/rejection';
import {
	InvitationInvalidError,
	StoreConflict,
} from '../../errors/janus-error';
import { createMemoryInvitations, createMemoryStores } from '../port/memory';
import type { InvitationStore } from '../port/types';
import { DAY, invite, setup } from './invitations.fixtures';

describe('invitations.accept: a code that cannot be accepted', () => {
	const invalid = async (promise: Promise<unknown>) => {
		const error = await rejection(promise);
		expect(error).toBeInstanceOf(InvitationInvalidError);
		expect((error as InvitationInvalidError).field).toBe('code');
		return error as InvitationInvalidError;
	};

	it('refuses an unknown, a malformed and a missing code alike', async () => {
		const { auth } = setup();
		const unknown = await invalid(
			auth.invitations.accept({ code: 'x'.repeat(43), password }),
		);
		const malformed = await invalid(
			auth.invitations.accept({ code: 'nope', password }),
		);
		await invalid(auth.invitations.accept({ code: 7 as never, password }));
		await invalid(auth.invitations.accept(undefined as never));
		expect(unknown.message).toBe(malformed.message);
	});

	it('answers a version that moves while the acceptor is recorded as the one code', async () => {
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
		const issued = await auth.invitations.issue(invite('a@example.com'));

		await invalid(auth.invitations.accept({ code: issued.code, password }));
		expect((await store.findInvitation(issued.invitation.id))?.status).toBe(
			'pending',
		);
	});

	it('answers a taken login from findOrCreate as the one code, with the claim released', async () => {
		const memory = createMemoryStores();
		const stores = {
			...memory,
			users: {
				...memory.users,
				async insertUser(): Promise<never> {
					throw new StoreConflict('login', 'a login is taken');
				},
			},
		};
		const { auth, store } = setup({ stores });
		const issued = await auth.invitations.issue(invite('a@example.com'));

		await invalid(auth.invitations.accept({ code: issued.code, password }));
		expect((await store.findInvitation(issued.invitation.id))?.status).toBe(
			'pending',
		);
	});

	it('refuses a revoked invitation', async () => {
		const { auth } = setup();
		const issued = await auth.invitations.issue(invite('a@example.com'));
		await auth.invitations.revoke({ id: issued.invitation.id, scope: 'org-1' });

		await invalid(auth.invitations.accept({ code: issued.code, password }));
	});

	it('refuses a lapsed invitation, and accepts it again once resent', async () => {
		const { auth, clock } = setup();
		const issued = await auth.invitations.issue(invite('a@example.com'));
		clock.advance(8 * DAY);

		await invalid(auth.invitations.accept({ code: issued.code, password }));

		const sent = await auth.invitations.resend({
			id: issued.invitation.id,
			scope: 'org-1',
		});
		const result = await auth.invitations.accept({
			code: sent.code,
			password,
		});
		expect(result.status).toBe('signedIn');
	});

	it('refuses the code a resend replaced', async () => {
		const { auth } = setup();
		const issued = await auth.invitations.issue(invite('a@example.com'));
		await auth.invitations.resend({ id: issued.invitation.id, scope: 'org-1' });

		await invalid(auth.invitations.accept({ code: issued.code, password }));
	});

	it('lets exactly one of two concurrent accepts win', async () => {
		const accepted: unknown[] = [];
		const { auth } = setup({
			onAccepted: async (call) => {
				accepted.push(call);
			},
		});
		const issued = await auth.invitations.issue(invite('a@example.com'));

		const settled = await Promise.allSettled([
			auth.invitations.accept({ code: issued.code, password }),
			auth.invitations.accept({ code: issued.code, password }),
		]);

		expect(settled.filter((one) => one.status === 'fulfilled')).toHaveLength(1);
		const lost = settled.find((one) => one.status === 'rejected');
		expect((lost as PromiseRejectedResult).reason).toBeInstanceOf(
			InvitationInvalidError,
		);
		expect(accepted).toHaveLength(1);
	});
});
