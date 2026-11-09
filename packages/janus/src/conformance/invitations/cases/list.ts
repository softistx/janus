import { mintId } from '../../../ids/id';
import { equal } from '../../assert';
import { invitation } from '../fixtures';
import type { InvitationCase } from '../types';

const group = 'invitations';
const at = (iso: string) => new Date(iso);
const t = at('2026-03-01T00:00:00.000Z');

export const invitationListCases: readonly InvitationCase[] = [
	{
		id: 'invitations.list',
		group,
		name: 'listScopeInvitations pages one scope’s invitations in id order with a cursor, and leaves other scopes out',
		async run({ store }) {
			const scope = `org-${mintId()}`;
			const [a, b, c] = [mintId(), mintId(), mintId()].sort() as [
				string,
				string,
				string,
			];
			// Inserted out of order: the page is id order, not insertion order.
			await store.insertInvitation(invitation({ id: c, scope }));
			await store.insertInvitation(invitation({ id: a, scope }));
			await store.insertInvitation(invitation({ id: b, scope }));
			await store.insertInvitation(invitation({ scope: 'elsewhere' }));

			const first = await store.listScopeInvitations(scope, {
				status: null,
				first: 2,
				after: null,
			});
			equal(
				first.items.map((item) => item.id),
				[a, b],
				'listScopeInvitations: the first page',
			);
			equal(
				first.nextCursor,
				b,
				'listScopeInvitations: nextCursor is the last id',
			);

			const second = await store.listScopeInvitations(scope, {
				status: null,
				first: 2,
				after: first.nextCursor,
			});
			equal(
				second.items.map((item) => item.id),
				[c],
				'listScopeInvitations: the last page',
			);
			equal(
				second.nextCursor,
				null,
				'listScopeInvitations: the last page ends with null',
			);

			equal(
				(
					await store.listScopeInvitations(scope, {
						status: null,
						first: 3,
						after: null,
					})
				).nextCursor,
				null,
				'listScopeInvitations: a page that ends exactly has no cursor',
			);
			equal(
				await store.listScopeInvitations(scope, {
					status: null,
					first: 5,
					after: b,
				}),
				{ items: [await store.findInvitation(c)], nextCursor: null },
				'listScopeInvitations: a cursor past a stored id pages past it',
			);
			equal(
				await store.listScopeInvitations(`none-${mintId()}`, {
					status: null,
					first: 5,
					after: null,
				}),
				{ items: [], nextCursor: null },
				'listScopeInvitations: a scope without invitations has an empty page, never null',
			);
		},
	},
	{
		id: 'invitations.list.status',
		group,
		name: 'listScopeInvitations filters by status, and the cursor pages within the filter',
		async run({ store }) {
			const scope = `org-${mintId()}`;
			const ids = [mintId(), mintId(), mintId(), mintId()].sort() as [
				string,
				string,
				string,
				string,
			];
			for (const id of ids)
				await store.insertInvitation(invitation({ id, scope }));
			await store.updateInvitation(ids[1], 0, {
				updatedAt: t,
				status: 'revoked',
				revokedAt: t,
			});
			await store.updateInvitation(ids[2], 0, {
				updatedAt: t,
				status: 'accepted',
				acceptedBy: mintId(),
				acceptedAt: t,
			});

			const ofStatus = async (status: 'pending' | 'accepted' | 'revoked') =>
				(
					await store.listScopeInvitations(scope, {
						status,
						first: 10,
						after: null,
					})
				).items.map((item) => item.id);

			equal(
				await ofStatus('pending'),
				[ids[0], ids[3]],
				'listScopeInvitations: pending only',
			);
			equal(
				await ofStatus('revoked'),
				[ids[1]],
				'listScopeInvitations: revoked only',
			);
			equal(
				await ofStatus('accepted'),
				[ids[2]],
				'listScopeInvitations: accepted only',
			);

			const page = await store.listScopeInvitations(scope, {
				status: 'pending',
				first: 1,
				after: null,
			});
			equal(
				page.nextCursor,
				ids[0],
				'listScopeInvitations: a filtered page has a cursor while more match',
			);
			equal(
				(
					await store.listScopeInvitations(scope, {
						status: 'pending',
						first: 1,
						after: page.nextCursor,
					})
				).items.map((item) => item.id),
				[ids[3]],
				'listScopeInvitations: the cursor skips what the filter excludes',
			);
		},
	},
	{
		id: 'invitations.count-pending',
		group,
		name: 'countPendingInvitations counts one scope’s pending invitations that have not lapsed, and 0 for none',
		async run({ store }) {
			const scope = `org-${mintId()}`;
			const now = at('2026-06-01T00:00:00.000Z');
			const standing = invitation({ scope });
			const lapsed = invitation({
				scope,
				expiresAt: at('2026-05-01T00:00:00.000Z'),
			});
			const atNow = invitation({ scope, expiresAt: now });
			const revoked = invitation({ scope });
			await store.insertInvitation(standing);
			await store.insertInvitation(lapsed);
			await store.insertInvitation(atNow);
			await store.insertInvitation(revoked);
			await store.insertInvitation(invitation({ scope: 'elsewhere' }));
			await store.updateInvitation(revoked.id, 0, {
				updatedAt: t,
				status: 'revoked',
				revokedAt: t,
			});

			equal(
				await store.countPendingInvitations(scope, now),
				1,
				'countPendingInvitations: only the standing pending invitation, one expiring exactly now is lapsed',
			);
			equal(
				await store.countPendingInvitations(`none-${mintId()}`, now),
				0,
				'countPendingInvitations: a scope without invitations is 0',
			);
		},
	},
	{
		id: 'invitations.delete-scope',
		group,
		name: 'deleteScopeInvitations deletes every invitation of one scope, whatever its status, and answers how many',
		async run({ store }) {
			const scope = `org-${mintId()}`;
			const kept = invitation({ scope: 'elsewhere' });
			const revoked = invitation({ scope });
			await store.insertInvitation(invitation({ scope }));
			await store.insertInvitation(revoked);
			await store.insertInvitation(kept);
			await store.updateInvitation(revoked.id, 0, {
				updatedAt: t,
				status: 'revoked',
				revokedAt: t,
			});

			equal(
				await store.deleteScopeInvitations(scope),
				2,
				'deleteScopeInvitations: both are deleted',
			);
			equal(
				await store.deleteScopeInvitations(scope),
				0,
				'deleteScopeInvitations: a replay answers 0',
			);
			equal(
				await store.findInvitation(kept.id),
				kept,
				'deleteScopeInvitations: another scope is left alone',
			);
		},
	},
	{
		id: 'invitations.delete-expired',
		group,
		name: 'deleteExpiredInvitations, when implemented, deletes invitations expiring at or before the instant and answers how many',
		async run({ store }) {
			if (store.deleteExpiredInvitations === undefined) return;
			const old = invitation({ expiresAt: at('2026-01-10T00:00:00.000Z') });
			const edge = invitation({ expiresAt: at('2026-02-01T00:00:00.000Z') });
			const live = invitation({ expiresAt: at('2026-03-01T00:00:00.000Z') });
			await store.insertInvitation(old);
			await store.insertInvitation(edge);
			await store.insertInvitation(live);

			equal(
				await store.deleteExpiredInvitations(at('2026-02-01T00:00:00.000Z')),
				2,
				'deleteExpiredInvitations: at or before the instant',
			);
			equal(
				await store.findInvitation(live.id),
				live,
				'deleteExpiredInvitations: a later one is kept',
			);
		},
	},
];
