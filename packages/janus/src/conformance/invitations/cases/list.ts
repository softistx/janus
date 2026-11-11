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
	{
		id: 'invitations.list-filters',
		group,
		name: 'listScopeInvitations filters by role and ref, pages newest first with order desc, and stores the ref verbatim',
		async run({ store }) {
			const scope = `org-${mintId()}`;
			const [a, b, c, d] = [mintId(), mintId(), mintId(), mintId()].sort() as [
				string,
				string,
				string,
				string,
			];
			await store.insertInvitation(
				invitation({ id: c, scope, ref: 'p1', role: 'member' }),
			);
			await store.insertInvitation(
				invitation({ id: a, scope, ref: 'p1', role: 'admin' }),
			);
			await store.insertInvitation(
				invitation({ id: d, scope, ref: 'p2', role: 'member' }),
			);
			await store.insertInvitation(invitation({ id: b, scope }));
			await store.insertInvitation(
				invitation({ scope: 'elsewhere', ref: 'p1' }),
			);

			equal(
				(await store.findInvitation(a))?.ref,
				'p1',
				'findInvitation: the ref is stored as given',
			);
			equal(
				(await store.findInvitation(b))?.ref ?? null,
				null,
				'findInvitation: no ref reads as null',
			);

			const ids = async (
				query: Partial<Parameters<typeof store.listScopeInvitations>[1]>,
			) =>
				(
					await store.listScopeInvitations(scope, {
						status: null,
						first: 10,
						after: null,
						...query,
					})
				).items.map((item) => item.id);
			equal(await ids({ ref: 'p1' }), [a, c], 'listScopeInvitations: by ref');
			equal(
				await ids({ role: 'member' }),
				[b, c, d],
				'listScopeInvitations: by role',
			);
			equal(
				await ids({ ref: 'p1', role: 'member' }),
				[c],
				'listScopeInvitations: by ref and role',
			);
			equal(
				await ids({ ref: 'none' }),
				[],
				'listScopeInvitations: an unknown ref is an empty page',
			);
			equal(
				await ids({ order: 'desc' }),
				[d, c, b, a],
				'listScopeInvitations: newest first',
			);

			const first = await store.listScopeInvitations(scope, {
				status: null,
				first: 3,
				after: null,
				order: 'desc',
			});
			equal(
				first.nextCursor,
				b,
				'listScopeInvitations: desc nextCursor is the last id of the page',
			);
			equal(
				await store.listScopeInvitations(scope, {
					status: null,
					first: 3,
					after: first.nextCursor,
					order: 'desc',
				}),
				{ items: [await store.findInvitation(a)], nextCursor: null },
				'listScopeInvitations: desc pages past the cursor to smaller ids',
			);
		},
	},
	{
		id: 'invitations.count',
		group,
		name: 'countScopeInvitations counts one scope by status, role and ref, whatever the page',
		async run({ store }) {
			if (store.countScopeInvitations === undefined) return;
			const scope = `org-${mintId()}`;
			await store.insertInvitation(
				invitation({ scope, ref: 'p1', role: 'admin' }),
			);
			await store.insertInvitation(
				invitation({ scope, ref: 'p1', status: 'revoked' }),
			);
			await store.insertInvitation(invitation({ scope }));
			await store.insertInvitation(
				invitation({ scope: 'elsewhere', ref: 'p1' }),
			);

			const count = (
				filter: Partial<{
					status: 'pending' | 'revoked' | null;
					role: string | null;
					ref: string | null;
				}>,
			) =>
				store.countScopeInvitations?.(scope, {
					status: null,
					role: null,
					ref: null,
					...filter,
				});
			equal(await count({}), 3, 'countScopeInvitations: all');
			equal(
				await count({ status: 'pending' }),
				2,
				'countScopeInvitations: by status',
			);
			equal(await count({ ref: 'p1' }), 2, 'countScopeInvitations: by ref');
			equal(
				await count({ ref: 'p1', role: 'admin' }),
				1,
				'countScopeInvitations: by ref and role',
			);
			equal(
				await count({ ref: 'p1', status: 'revoked' }),
				1,
				'countScopeInvitations: by ref and status',
			);
			equal(
				await store.countScopeInvitations(`none-${mintId()}`, {
					status: null,
					role: null,
					ref: null,
				}),
				0,
				'countScopeInvitations: an empty scope is 0',
			);
		},
	},
];
