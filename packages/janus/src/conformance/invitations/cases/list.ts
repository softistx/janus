import { mintId } from '../../../ids/id';
import { equal } from '../../assert';
import { invitation } from '../fixtures';
import type { InvitationCase } from '../types';

const group = 'invitations';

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
];
