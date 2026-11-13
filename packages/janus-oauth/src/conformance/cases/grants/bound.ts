import { mintId } from '@softistx/janus';
import { equal, ok, rejects } from '../../assert';
import { at, grantOf, T0 } from '../../fixtures';
import type { OAuthStoreCase } from '../../types';

const WORKSPACE = { type: 'workspace', id: 'w-1' } as const;

/**
 * The optional `bound` capability (`listBoundGrants`): a store that does not
 * implement it passes these cases untried, and is never handed a `bound`;
 * one that does must keep the grant's `bound` and list by it.
 */
export const grantBoundCases: readonly OAuthStoreCase[] = [
	{
		id: 'grants.boundRoundTrip',
		group: 'grants',
		name: 'keeps the bound object of a grant and answers it on every read; a grant bound to none has no bound',
		async run({ store }) {
			if (store.listBoundGrants === undefined) return;
			const userId = mintId(T0);
			const bound = grantOf({
				id: mintId(T0),
				userId,
				resource: 'https://api.example.com/a',
				bound: { type: 'workspace', id: 'Ｗ-1 ÿ' },
			});
			const unbound = grantOf({
				id: mintId(T0 + 1),
				userId,
				resource: 'https://api.example.com/b',
			});
			equal(
				(await store.upsertGrant(bound)).bound,
				bound.bound,
				'upsertGrant answers the bound object',
			);
			await store.upsertGrant(unbound);
			equal((await store.findGrant(bound.id))?.bound, bound.bound, 'findGrant');
			equal(
				(
					await store.findUserGrant(
						bound.userId,
						bound.clientId,
						bound.resource,
					)
				)?.bound,
				bound.bound,
				'findUserGrant',
			);
			const listed = await store.listUserGrants(bound.userId);
			equal(
				listed.map((g) => g.bound),
				[bound.bound, undefined],
				'listUserGrants: the bound object, then none',
			);
			const none = await store.findGrant(unbound.id);
			ok(
				none !== null && none.bound === undefined,
				'findGrant: a grant bound to none answers no bound',
			);
		},
	},
	{
		id: 'grants.boundUpsert',
		group: 'grants',
		name: 'upsertGrant sets the bound object of an existing grant from the new one, and removes it when the new one has none',
		async run({ store }) {
			if (store.listBoundGrants === undefined) return;
			const userId = mintId(T0);
			const first = grantOf({ id: mintId(T0), userId, bound: WORKSPACE });
			await store.upsertGrant(first);
			const moved = await store.upsertGrant(
				grantOf({
					id: mintId(T0 + 1),
					userId,
					updatedAt: at(5),
					bound: { type: 'workspace', id: 'w-2' },
				}),
			);
			equal(moved.id, first.id, 'the grant keeps its id');
			equal(moved.bound, { type: 'workspace', id: 'w-2' }, 'the new bound');
			const cleared = await store.upsertGrant(
				grantOf({ id: mintId(T0 + 2), userId, updatedAt: at(6) }),
			);
			ok(cleared.bound === undefined, 'no bound once upserted without one');
			const read = await store.findGrant(first.id);
			ok(
				read !== null && read.bound === undefined,
				'findGrant agrees: the bound is removed',
			);
		},
	},
	{
		id: 'grants.listByBound',
		group: 'grants',
		name: 'lists the grants bound to one object, standing and revoked, whatever the user or client, in id order, a page at a time',
		async run({ store }) {
			if (store.listBoundGrants === undefined) return;
			const ids = [0, 1, 2].map((n) => mintId(T0 + n));
			const mine = ids.map((id, n) =>
				grantOf({
					id,
					userId: mintId(T0 + 10 + n),
					clientId: `client-${n}`,
					bound: WORKSPACE,
				}),
			);
			const others = [
				grantOf({
					id: mintId(T0 + 5),
					resource: 'https://api.example.com/other',
					bound: { type: 'workspace', id: 'w-2' },
				}),
				grantOf({
					id: mintId(T0 + 6),
					resource: 'https://api.example.com/account',
					bound: { type: 'account', id: 'w-1' },
				}),
				grantOf({
					id: mintId(T0 + 7),
					resource: 'https://api.example.com/none',
				}),
			];
			for (const grant of [...mine, ...others]) await store.upsertGrant(grant);
			await store.revokeGrant(ids[1] as string, at(10));

			const first = await store.listBoundGrants(WORKSPACE, { limit: 2 });
			equal(
				first.items.map((g) => g.id),
				[ids[0], ids[1]],
				'first page: same type and id only',
			);
			equal(first.items[1]?.revokedAt, at(10), 'a revoked grant is listed');
			equal(first.items[0]?.bound, WORKSPACE, 'the bound object is answered');
			const second = await store.listBoundGrants(WORKSPACE, {
				limit: 2,
				cursor: first.nextCursor ?? undefined,
			});
			equal(
				second.items.map((g) => g.id),
				[ids[2]],
				'second page',
			);
			equal(second.nextCursor, null, 'no cursor after the last page');
			equal(
				await store.listBoundGrants({ type: 'workspace', id: 'nobody' }),
				{ items: [], nextCursor: null },
				'an object without grants',
			);
			await rejects(
				store.listBoundGrants(WORKSPACE, { limit: 0 }),
				'a limit of 0 is refused',
			);
		},
	},
];
