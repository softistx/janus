import { describe, expect, it } from 'bun:test';
import { rejection } from '../../../test/rejection';
import { StoreConflict } from '../../errors/janus-error';
import { isId } from '../../ids/id';
import { createMemoryInvitations } from '../port/memory';
import type { InvitationStore } from '../port/types';
import { hashSecret } from '../secrets';
import { DAY, invite, inviter, setup } from './invitations.fixtures';

describe('invitations.issue', () => {
	it('stores an invitation and answers its code once, as a hash in the store', async () => {
		const { auth, store, clock } = setup();

		const { invitation, code } = await auth.invitations.issue({
			...invite('  Grace@Example.com '),
			locale: 'fr',
		});

		expect(code).toMatch(/^[A-Za-z0-9_-]{43}$/);
		expect(isId(invitation.id)).toBe(true);
		expect(invitation).toEqual({
			id: invitation.id,
			scope: 'org-1',
			email: 'grace@example.com',
			name: 'Grace',
			role: 'member',
			locale: 'fr',
			ref: null,
			type: 'user',
			invitedBy: inviter,
			status: 'pending',
			createdAt: clock.now(),
			updatedAt: clock.now(),
			expiresAt: new Date(clock.now().getTime() + 7 * DAY),
			acceptedBy: null,
			acceptedAt: null,
			revokedAt: null,
			revokedBy: null,
			resentBy: null,
		});
		const stored = await store.findInvitation(invitation.id);
		expect(stored?.codeHash).toBe(hashSecret(code));
		expect(JSON.stringify(stored)).not.toContain(code);
	});

	it('keeps no locale as null', async () => {
		const { auth } = setup();

		const { invitation } = await auth.invitations.issue(
			invite('a@example.com'),
		);

		expect(invitation.locale).toBeNull();
	});

	it('revokes the pending invitation of the same address and makes a new one', async () => {
		const { auth, store, events } = setup();
		const first = await auth.invitations.issue(invite('a@example.com'));

		const second = await auth.invitations.issue(invite('A@example.com'));

		expect(second.invitation.id).not.toBe(first.invitation.id);
		expect(second.code).not.toBe(first.code);
		expect((await store.findInvitation(first.invitation.id))?.status).toBe(
			'revoked',
		);
		expect((await auth.invitations.list('org-1')).items).toHaveLength(2);
		expect(events.map((event) => event.type)).toEqual([
			'invitation.issued',
			'invitation.revoked',
			'invitation.issued',
		]);
		expect(events[1]?.invitationId).toBe(first.invitation.id);
	});

	it('revokes a pending invitation that has lapsed too', async () => {
		const { auth, store, clock } = setup();
		const first = await auth.invitations.issue(invite('a@example.com'));
		clock.advance(8 * DAY);

		const second = await auth.invitations.issue(invite('a@example.com'));

		const lapsed = await store.findInvitation(first.invitation.id);
		expect(lapsed?.status).toBe('revoked');
		expect(lapsed?.revokedAt).toEqual(clock.now());
		expect(second.invitation.status).toBe('pending');
		expect(
			(await auth.invitations.list('org-1', { status: 'pending' })).items,
		).toHaveLength(1);
	});

	it('does not touch the invitation of the same address in another scope, or another address', async () => {
		const { auth } = setup();
		await auth.invitations.issue(invite('a@example.com', 'org-1'));
		await auth.invitations.issue(invite('a@example.com', 'org-2'));
		await auth.invitations.issue(invite('b@example.com', 'org-1'));

		expect(
			(await auth.invitations.list('org-1', { status: 'pending' })).items,
		).toHaveLength(2);
		expect(
			(await auth.invitations.list('org-2', { status: 'pending' })).items,
		).toHaveLength(1);
	});

	it('answers INVITATION_PENDING when the place is refused and nobody holds it', async () => {
		const store: InvitationStore = {
			...createMemoryInvitations(),
			insertInvitation: async () => false,
		};
		const { auth } = setup({ store });

		const error = await rejection(
			auth.invitations.issue(invite('a@example.com')),
		);

		expect(error).toBeInstanceOf(StoreConflict);
		expect((error as StoreConflict).code).toBe('INVITATION_PENDING');
	});

	it('leaves exactly one pending invitation after concurrent issues for one address', async () => {
		for (let round = 0; round < 25; round += 1) {
			const { auth } = setup();
			const email = `r${round}@example.com`;

			const settled = await Promise.allSettled([
				auth.invitations.issue(invite(email)),
				auth.invitations.issue(invite(email)),
				auth.invitations.issue(invite(email)),
			]);

			const pending = (
				await auth.invitations.list('org-1', { status: 'pending' })
			).items;
			expect(pending).toHaveLength(1);
			const won = settled.flatMap((result) =>
				result.status === 'fulfilled' ? [result.value.invitation.id] : [],
			);
			expect(won).toEqual([pending[0]?.id as string]);
			for (const result of settled) {
				if (result.status === 'rejected') {
					expect((result.reason as StoreConflict).code).toBe(
						'INVITATION_PENDING',
					);
				}
			}
		}
	});

	it('replaces an existing pending invitation once when several issues race for the address', async () => {
		for (let round = 0; round < 25; round += 1) {
			const { auth } = setup();
			const email = `s${round}@example.com`;
			await auth.invitations.issue(invite(email));

			await Promise.allSettled([
				auth.invitations.issue(invite(email)),
				auth.invitations.issue(invite(email)),
				auth.invitations.issue(invite(email)),
			]);

			expect(
				(await auth.invitations.list('org-1', { status: 'pending' })).items,
			).toHaveLength(1);
		}
	});

	it('warns and carries on when the events listener throws', async () => {
		const { auth } = setup({
			listener: () => {
				throw new Error('queue down');
			},
		});
		const warnings: { code?: string }[] = [];
		const onWarning = (warning: { code?: string }) => warnings.push(warning);
		process.on('warning', onWarning);

		const { invitation } = await auth.invitations.issue(
			invite('a@example.com'),
		);
		await new Promise((resolve) => setTimeout(resolve, 5));
		process.off('warning', onWarning);

		expect(invitation.status).toBe('pending');
		expect(
			warnings.some((warning) => warning.code === 'JANUS_EVENT_FAILED'),
		).toBe(true);
	});
});
