import { mintId } from '../../../ids/id';
import { equal } from '../../assert';
import { invitation } from '../fixtures';
import type { InvitationCase } from '../types';

const group = 'invitations';
const at = (iso: string) => new Date(iso);
const t = at('2026-03-01T00:00:00.000Z');

export const invitationListStatusCases: readonly InvitationCase[] = [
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
];
