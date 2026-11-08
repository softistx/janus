import { describe, expect, it } from 'bun:test';
import { rejection } from '../../../test/rejection';
import {
	InvitationLimitError,
	InvitationNotPendingError,
	NotFoundError,
} from '../../errors/janus-error';
import { mintId } from '../../ids/id';
import { createMemoryInvitations } from '../port/memory';
import type { InvitationStore } from '../port/types';
import { hashSecret } from '../secrets';
import { DAY, invite, setup } from './invitations.fixtures';

describe('invitations.resend', () => {
	it('gives a new code and a new lifetime, and the old code stops naming it', async () => {
		const { auth, store, clock, events } = setup();
		const issued = await auth.invitations.issue(invite('a@example.com'));
		clock.advance(3 * DAY);

		const sent = await auth.invitations.resend({
			id: issued.invitation.id,
			scope: 'org-1',
		});

		expect(sent.code).not.toBe(issued.code);
		expect(sent.invitation.id).toBe(issued.invitation.id);
		expect(sent.invitation.expiresAt).toEqual(
			new Date(clock.now().getTime() + 7 * DAY),
		);
		expect(sent.invitation.updatedAt).toEqual(clock.now());
		expect(sent.invitation.createdAt).toEqual(issued.invitation.createdAt);
		expect((await store.findInvitation(sent.invitation.id))?.codeHash).toBe(
			hashSecret(sent.code),
		);
		expect(
			await store.findInvitationByCodeHash(hashSecret(issued.code)),
		).toBeNull();
		expect(events.at(-1)?.type).toBe('invitation.resent');
	});

	it('works on a pending invitation that has lapsed', async () => {
		const { auth, clock } = setup();
		const issued = await auth.invitations.issue(invite('a@example.com'));
		clock.advance(30 * DAY);

		const sent = await auth.invitations.resend({
			id: issued.invitation.id,
			scope: 'org-1',
		});

		expect((await auth.invitations.preview(sent.code)).id).toBe(
			issued.invitation.id,
		);
	});

	it('refuses to revive a lapsed invitation when the scope is at its limit', async () => {
		const { auth, store, clock } = setup({ maxPending: 1 });
		const old = await auth.invitations.issue(invite('a@example.com'));
		clock.advance(30 * DAY);
		// The lapsed one no longer counts: room for another, which fills the scope.
		await auth.invitations.issue(invite('b@example.com'));
		const before = await store.findInvitation(old.invitation.id);

		const error = await rejection(
			auth.invitations.resend({ id: old.invitation.id, scope: 'org-1' }),
		);

		expect(error).toBeInstanceOf(InvitationLimitError);
		expect((error as InvitationLimitError).code).toBe('INVITATION_LIMIT');
		expect(await store.findInvitation(old.invitation.id)).toEqual(before);
	});

	it('puts a revived invitation back to lapsed when a competing one took the last place', async () => {
		const real = createMemoryInvitations();
		let competing: (() => Promise<void>) | null = null;
		const store: InvitationStore = {
			...real,
			updateInvitation: async (id, version, patch) => {
				const written = await real.updateInvitation(id, version, patch);
				if (competing !== null && patch.codeHash !== undefined) {
					const run = competing;
					competing = null;
					await run();
				}
				return written;
			},
		};
		const { auth, clock } = setup({ store, maxPending: 1 });
		const old = await auth.invitations.issue(invite('a@example.com'));
		clock.advance(30 * DAY);
		const before = await store.findInvitation(old.invitation.id);
		// Right after the revive write, another pending invitation takes a place.
		competing = async () => {
			await real.insertInvitation({
				...(before as NonNullable<typeof before>),
				id: mintId(clock.now().getTime()),
				email: 'b@example.com',
				codeHash: 'competing',
				version: 0,
				updatedAt: clock.now(),
				expiresAt: new Date(clock.now().getTime() + 7 * DAY),
			});
		};

		const error = await rejection(
			auth.invitations.resend({ id: old.invitation.id, scope: 'org-1' }),
		);

		expect(error).toBeInstanceOf(InvitationLimitError);
		const after = await store.findInvitation(old.invitation.id);
		expect(after?.codeHash).toBe(before?.codeHash);
		expect(after?.expiresAt).toEqual(before?.expiresAt);
	});

	it('revives a lapsed invitation when the scope has room, and resends a live one at the limit', async () => {
		const { auth, clock } = setup({ maxPending: 1 });
		const lapsed = await auth.invitations.issue(invite('a@example.com'));
		clock.advance(30 * DAY);
		const revived = await auth.invitations.resend({
			id: lapsed.invitation.id,
			scope: 'org-1',
		});
		expect((await auth.invitations.preview(revived.code)).id).toBe(
			lapsed.invitation.id,
		);

		// Now live and alone at the limit: a resend takes no new place.
		const again = await auth.invitations.resend({
			id: lapsed.invitation.id,
			scope: 'org-1',
		});
		expect(again.invitation.id).toBe(lapsed.invitation.id);
	});

	it('refuses a revoked invitation with INVITATION_NOT_PENDING', async () => {
		const { auth, store } = setup();
		const issued = await auth.invitations.issue(invite('a@example.com'));
		await auth.invitations.revoke({ id: issued.invitation.id, scope: 'org-1' });
		const before = await store.findInvitation(issued.invitation.id);

		const error = await rejection(
			auth.invitations.resend({ id: issued.invitation.id, scope: 'org-1' }),
		);

		expect(error).toBeInstanceOf(InvitationNotPendingError);
		expect((error as InvitationNotPendingError).code).toBe(
			'INVITATION_NOT_PENDING',
		);
		expect(await store.findInvitation(issued.invitation.id)).toEqual(before);
	});

	it('refuses an accepted invitation with INVITATION_NOT_PENDING', async () => {
		const { auth, store } = setup();
		const issued = await auth.invitations.issue(invite('a@example.com'));
		const stored = await store.findInvitation(issued.invitation.id);
		await store.updateInvitation(issued.invitation.id, stored?.version ?? 0, {
			updatedAt: new Date(),
			status: 'accepted',
			acceptedBy: mintId(),
			acceptedAt: new Date(),
		});

		for (const call of [auth.invitations.resend, auth.invitations.revoke]) {
			const error = await rejection(
				call({ id: issued.invitation.id, scope: 'org-1' }),
			);
			expect(error).toBeInstanceOf(InvitationNotPendingError);
		}
	});

	it('answers NOT_FOUND across scopes, and for an unknown or malformed id, alike', async () => {
		const { auth } = setup();
		const issued = await auth.invitations.issue(invite('a@example.com'));

		for (const input of [
			{ id: issued.invitation.id, scope: 'org-2' },
			{ id: mintId(), scope: 'org-1' },
			{ id: 'nope', scope: 'org-1' },
			{ id: undefined, scope: 'org-1' },
			{ id: issued.invitation.id, scope: undefined },
		]) {
			for (const call of [auth.invitations.resend, auth.invitations.revoke]) {
				const error = await rejection(call(input as never));
				expect(error).toBeInstanceOf(NotFoundError);
				expect((error as NotFoundError).code).toBe('NOT_FOUND');
			}
		}
		expect(
			(await auth.invitations.list('org-1', { status: 'pending' })).items,
		).toHaveLength(1);
	});
});

describe('invitations.revoke', () => {
	it('revokes a pending invitation, answers it as revoked and tells the listener', async () => {
		const { auth, store, clock, events } = setup();
		const issued = await auth.invitations.issue(invite('a@example.com'));
		clock.advance(1000);

		const revoked = await auth.invitations.revoke({
			id: issued.invitation.id,
			scope: 'org-1',
		});

		expect(revoked.status).toBe('revoked');
		expect(revoked.revokedAt).toEqual(clock.now());
		expect(revoked.updatedAt).toEqual(clock.now());
		expect((await store.findInvitation(revoked.id))?.status).toBe('revoked');
		expect(events.at(-1)).toMatchObject({
			type: 'invitation.revoked',
			invitationId: revoked.id,
			scope: 'org-1',
		});
		expect(Object.keys(events.at(-1) ?? {}).sort()).toEqual([
			'id',
			'invitationId',
			'invitedBy',
			'occurredAt',
			'scope',
			'type',
		]);
	});

	it('revokes a lapsed pending invitation', async () => {
		const { auth, clock } = setup();
		const issued = await auth.invitations.issue(invite('a@example.com'));
		clock.advance(30 * DAY);

		const revoked = await auth.invitations.revoke({
			id: issued.invitation.id,
			scope: 'org-1',
		});

		expect(revoked.status).toBe('revoked');
	});

	it('refuses a second revoke with INVITATION_NOT_PENDING', async () => {
		const { auth } = setup();
		const issued = await auth.invitations.issue(invite('a@example.com'));
		const input = { id: issued.invitation.id, scope: 'org-1' };
		await auth.invitations.revoke(input);

		const error = await rejection(auth.invitations.revoke(input));

		expect(error).toBeInstanceOf(InvitationNotPendingError);
	});

	it('frees the address for a new invitation', async () => {
		const { auth } = setup({ maxPending: 1 });
		const issued = await auth.invitations.issue(invite('a@example.com'));
		await auth.invitations.revoke({ id: issued.invitation.id, scope: 'org-1' });

		const again = await auth.invitations.issue(invite('b@example.com'));

		expect(again.invitation.status).toBe('pending');
	});

	it('reads a version that moved again instead of failing', async () => {
		const { auth, store } = setup();
		const issued = await auth.invitations.issue(invite('a@example.com'));
		let moved = false;
		const racing = {
			...store,
			updateInvitation: async (
				...args: Parameters<typeof store.updateInvitation>
			) => {
				if (!moved) {
					moved = true;
					// Another writer got in first.
					await store.updateInvitation(args[0], args[1], {
						updatedAt: new Date(),
						name: 'Other',
					});
				}
				return store.updateInvitation(...args);
			},
		};
		const context = setup({ store: racing });
		const own = await context.auth.invitations.issue(invite('a@example.com'));
		moved = false;

		const revoked = await context.auth.invitations.revoke({
			id: own.invitation.id,
			scope: 'org-1',
		});

		expect(revoked.status).toBe('revoked');
		expect(revoked.name).toBe('Other');
		expect(issued.invitation.status).toBe('pending');
	});
});
