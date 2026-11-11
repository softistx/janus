import { describe, expect, it } from 'bun:test';
import { accepted, DAY, lapsed, revoked, WHEN } from './history.fixtures';
import { setup } from './invitations.fixtures';

const page = { status: null, first: 50, after: null } as const;

describe('invitations.importHistory', () => {
	describe('re-running', () => {
		it('reports every record present the second time, and writes nothing', async () => {
			const { auth, store } = setup();
			const records = [accepted('i1'), revoked('i2'), lapsed('i3')] as never[];

			const first = await auth.invitations.importHistory(records);
			const second = await auth.invitations.importHistory(records);

			expect(first.inserted).toBe(3);
			expect(second).toMatchObject({ inserted: 0, present: 3, refused: 0 });
			expect(second.items.map((item) => item.id)).toEqual(
				first.items.map((item) => item.id),
			);
			expect(
				(await store.listScopeInvitations('org-1', page)).items,
			).toHaveLength(3);
		});

		it('keeps the same key in another scope apart', async () => {
			const { auth } = setup();

			const report = await auth.invitations.importHistory([
				accepted('same') as never,
				accepted('same', { scope: 'org-2' }) as never,
			]);

			expect(report.inserted).toBe(2);
			expect(report.items[0]?.id).not.toBe(report.items[1]?.id);
		});
	});

	describe('dryRun', () => {
		it('reports what would happen and writes nothing', async () => {
			const { auth, store } = setup();

			const report = await auth.invitations.importHistory(
				[accepted('d1'), lapsed('d2')] as never[],
				{ dryRun: true },
			);

			expect(report).toMatchObject({ dryRun: true, inserted: 2, refused: 0 });
			expect((await store.listScopeInvitations('org-1', page)).items).toEqual(
				[],
			);
		});

		it('checks pending-held against the store and the batch without writing', async () => {
			const { auth, store } = setup();
			await auth.invitations.issue({
				scope: 'org-1',
				email: 'h1@example.com',
				name: 'G',
				role: 'member',
				invitedBy: null,
			});

			const report = await auth.invitations.importHistory(
				[
					lapsed('h1'),
					lapsed('h2'),
					lapsed('h3', { email: 'h2@example.com' }),
				] as never[],
				{ dryRun: true },
			);

			expect(
				report.items.map((item) => item.outcome === 'refused' && item.reason),
			).toEqual(['pending-held', false, 'pending-held']);
			expect(
				(await store.listScopeInvitations('org-1', page)).items,
			).toHaveLength(1);
		});

		it('reports a record present in a dry run after a real one', async () => {
			const { auth } = setup();
			await auth.invitations.importHistory([accepted('d3') as never]);

			const report = await auth.invitations.importHistory(
				[accepted('d3') as never],
				{
					dryRun: true,
				},
			);

			expect(report).toMatchObject({ dryRun: true, present: 1, inserted: 0 });
		});
	});

	it('refuses the same scope and key under another createdAt as key-taken, with the stored id, and throws nothing', async () => {
		const { auth, store } = setup();
		const first = await auth.invitations.importHistory([
			accepted('kt') as never,
		]);

		const shifted = await auth.invitations.importHistory([
			accepted('kt', { createdAt: new Date(WHEN.getTime() + DAY) }) as never,
		]);

		expect(shifted).toMatchObject({ inserted: 0, present: 0, refused: 1 });
		expect(shifted.items[0]).toMatchObject({
			outcome: 'refused',
			reason: 'key-taken',
			key: 'kt',
			id: first.items[0]?.id,
		});
		expect(
			(await store.listScopeInvitations('org-1', page)).items,
		).toHaveLength(1);
	});
});
