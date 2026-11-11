import { mintId } from '../../../ids/id';
import { equal } from '../../assert';
import { invitation } from '../fixtures';
import type { InvitationCase } from '../types';

const group = 'invitations';
const now = new Date('2026-06-01T00:00:00.000Z');
const before = new Date('2026-05-01T00:00:00.000Z');
const after = new Date('2026-07-01T00:00:00.000Z');

/** Five records: live, lapsed, lapsed exactly at `now`, accepted past its expiry, revoked past its expiry. */
async function seed(
	store: Parameters<InvitationCase['run']>[0]['store'],
): Promise<{
	scope: string;
	ids: {
		live: string;
		lapsed: string;
		boundary: string;
		accepted: string;
		revoked: string;
	};
}> {
	const scope = `org-${mintId()}`;
	const ids = {
		live: mintId(),
		lapsed: mintId(),
		boundary: mintId(),
		accepted: mintId(),
		revoked: mintId(),
	};
	await store.insertInvitation(
		invitation({ id: ids.live, scope, expiresAt: after }),
	);
	await store.insertInvitation(
		invitation({ id: ids.lapsed, scope, expiresAt: before }),
	);
	await store.insertInvitation(
		invitation({ id: ids.boundary, scope, expiresAt: now }),
	);
	for (const [id, status] of [
		[ids.accepted, 'accepted'],
		[ids.revoked, 'revoked'],
	] as const) {
		await store.insertInvitation(
			invitation({ id, scope, status, expiresAt: before }),
		);
	}
	return { scope, ids };
}

export const invitationListLapsedCases: readonly InvitationCase[] = [
	{
		id: 'invitations.list.lapsed',
		group,
		name: 'listScopeInvitations leaves lapsed pending invitations out or keeps only them, the boundary lapsed, accepted and revoked never',
		async run({ store }) {
			const { scope, ids } = await seed(store);
			const ofMode = async (
				mode: 'exclude' | 'only' | null,
				status: 'pending' | 'accepted' | null = null,
			) =>
				(
					await store.listScopeInvitations(scope, {
						status,
						first: 10,
						after: null,
						lapsed: mode === null ? null : { mode, now },
					})
				).items
					.map((item) => item.id)
					.sort();
			const sorted = (...list: string[]) => list.sort();

			equal(
				await ofMode('only'),
				sorted(ids.lapsed, ids.boundary),
				'listScopeInvitations: only keeps the lapsed, expiresAt === now included',
			);
			equal(
				await ofMode('exclude'),
				sorted(ids.live, ids.accepted, ids.revoked),
				'listScopeInvitations: exclude keeps every other record, of any status',
			);
			equal(
				(await ofMode(null)).length,
				5,
				'listScopeInvitations: null is no filter',
			);
			equal(
				await ofMode('only', 'accepted'),
				[],
				'listScopeInvitations: an accepted record is never lapsed',
			);
			equal(
				await ofMode('exclude', 'accepted'),
				[ids.accepted],
				'listScopeInvitations: exclude with a status intersects',
			);
			equal(
				await ofMode('only', 'pending'),
				sorted(ids.lapsed, ids.boundary),
				'listScopeInvitations: only with pending',
			);

			const page = await store.listScopeInvitations(scope, {
				status: null,
				first: 1,
				after: null,
				lapsed: { mode: 'exclude', now },
			});
			equal(
				page.items.length === 1 && page.nextCursor !== null,
				true,
				'listScopeInvitations: a page of the filter has a cursor while more match',
			);
		},
	},
	{
		id: 'invitations.count.lapsed',
		group,
		name: 'countScopeInvitations follows the lapsed filter, alone and with a status',
		async run({ store }) {
			if (store.countScopeInvitations === undefined) return;
			const { scope } = await seed(store);
			const count = (
				mode: 'exclude' | 'only' | null,
				status: 'pending' | 'accepted' | null = null,
			) =>
				store.countScopeInvitations?.(scope, {
					status,
					role: null,
					ref: null,
					lapsed: mode === null ? null : { mode, now },
				});
			equal(await count(null), 5, 'countScopeInvitations: no filter');
			equal(await count('only'), 2, 'countScopeInvitations: only');
			equal(await count('exclude'), 3, 'countScopeInvitations: exclude');
			equal(
				await count('only', 'accepted'),
				0,
				'countScopeInvitations: accepted is never lapsed',
			);
			equal(
				await count('exclude', 'pending'),
				1,
				'countScopeInvitations: exclude with pending',
			);
			equal(
				await count('only', 'pending'),
				2,
				'countScopeInvitations: only with pending',
			);
		},
	},
];
