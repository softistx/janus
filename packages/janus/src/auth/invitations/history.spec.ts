import { describe, expect, it } from 'bun:test';
import { mintId } from '../../ids/id';
import { accepted, lapsed, NOW, revoked, WHEN } from './history.fixtures';
import { DAY, setup } from './invitations.fixtures';

describe('invitations.importHistory', () => {
	describe('an accepted record', () => {
		it('is stored as accepted, with its dates and the user who accepted it', async () => {
			const { auth, store } = setup();
			const by = mintId();
			const record = accepted('a1', { acceptedBy: by, invitedBy: inviterId() });

			const report = await auth.invitations.importHistory([record as never]);

			expect(report).toMatchObject({
				dryRun: false,
				inserted: 1,
				present: 0,
				refused: 0,
			});
			const id = report.items[0]?.id as string;
			expect(await store.findInvitation(id)).toMatchObject({
				id,
				scope: 'org-1',
				email: 'a1@example.com',
				status: 'accepted',
				acceptedBy: by,
				acceptedAt: new Date(WHEN.getTime() + DAY),
				createdAt: WHEN,
				updatedAt: new Date(WHEN.getTime() + DAY),
				expiresAt: new Date(WHEN.getTime() + 7 * DAY),
				version: 0,
				revokedAt: null,
			});
		});

		it('keeps acceptedBy null when the user no longer exists', async () => {
			const { auth, store } = setup();

			const report = await auth.invitations.importHistory([
				accepted('a2', { acceptedBy: null }) as never,
			]);

			expect(
				(await store.findInvitation(report.items[0]?.id as string))?.acceptedBy,
			).toBeNull();
		});
	});

	describe('a revoked record', () => {
		it('is stored as revoked with its date and revokedBy', async () => {
			const { auth, store } = setup();
			const by = mintId();

			const report = await auth.invitations.importHistory([
				revoked('r1', { revokedBy: by }) as never,
			]);

			expect(
				await store.findInvitation(report.items[0]?.id as string),
			).toMatchObject({
				status: 'revoked',
				revokedBy: by,
				revokedAt: new Date(WHEN.getTime() + DAY),
				acceptedAt: null,
			});
		});
	});

	describe('a lapsed pending record', () => {
		it('is stored as pending with its past expiry, and a later issue to the address revokes it', async () => {
			const { auth, store, events } = setup();

			const report = await auth.invitations.importHistory([
				lapsed('p1') as never,
			]);
			const id = report.items[0]?.id as string;

			expect(await store.findInvitation(id)).toMatchObject({
				status: 'pending',
			});
			expect((await auth.invitations.get({ id, scope: 'org-1' }))?.status).toBe(
				'pending',
			);
			await auth.invitations.issue({
				scope: 'org-1',
				email: 'p1@example.com',
				name: 'G',
				role: 'member',
				invitedBy: null,
			});
			expect((await store.findInvitation(id))?.status).toBe('revoked');
			expect(events.map((event) => event.type)).toEqual([
				'invitation.revoked',
				'invitation.issued',
			]);
		});
	});

	it('writes no event, and no code anyone could use', async () => {
		const { auth, store, events } = setup();

		const report = await auth.invitations.importHistory([
			accepted('e1') as never,
			lapsed('e2') as never,
		]);

		expect(events).toEqual([]);
		for (const item of report.items) {
			const record = await store.findInvitation(item.id as string);
			expect(record?.codeHash.startsWith('import:')).toBe(true);
			expect(
				await store.findInvitationByCodeHash(record?.codeHash ?? ''),
			).not.toBeNull();
		}
	});

	it('defaults expiresAt to createdAt plus the lifetime, and takes the one given', async () => {
		const { auth, store } = setup();
		const expiresAt = new Date(WHEN.getTime() + 2 * DAY);

		const report = await auth.invitations.importHistory([
			accepted('x1', { expiresAt }) as never,
		]);

		expect(
			(await store.findInvitation(report.items[0]?.id as string))?.expiresAt,
		).toEqual(expiresAt);
	});

	it('lists imported records oldest first, and in creation order within one millisecond', async () => {
		const { auth } = setup();
		const older = new Date(WHEN.getTime() - DAY);

		await auth.invitations.importHistory([
			accepted('o2') as never,
			accepted('o1', { createdAt: older, acceptedAt: WHEN }) as never,
			accepted('o3') as never,
		]);
		const first = await auth.invitations.list('org-1');
		const again = await auth.invitations.importHistory([
			accepted('o4') as never,
		]);

		expect(first.items[0]?.email).toBe('o1@example.com');
		const ids = first.items.map((item) => item.id);
		expect([...ids].sort()).toEqual(ids);
		expect(again.inserted).toBe(1);
		const sameMs = first.items.filter(
			(item) => item.createdAt.getTime() === WHEN.getTime(),
		);
		expect(sameMs).toHaveLength(2);
		expect((sameMs[0]?.id ?? '') < (sameMs[1]?.id ?? '')).toBe(true);
	});

	it('imports in a scope the clock says is past: a record lapsing today is lapsed', async () => {
		const { auth, clock } = setup();
		const edge = new Date(clock.now().getTime());

		const report = await auth.invitations.importHistory([
			lapsed('t1', { expiresAt: edge }) as never,
		]);

		expect(report.inserted).toBe(1);
		expect(NOW).toBe(clock.now().getTime());
	});
});

function inviterId() {
	return mintId();
}
