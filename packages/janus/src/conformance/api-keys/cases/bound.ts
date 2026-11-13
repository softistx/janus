import type { ApiKeyBound, ApiKeyStore } from '../../../auth/port/types';
import { mintId } from '../../../ids/id';
import { equal } from '../../assert';
import { apiKey } from '../fixtures';
import type { ApiKeyCase } from '../types';

const group = 'apiKeys';
const needs = 'bound';
const at = (iso: string) => new Date(iso);

/** The `bound` capability's methods, present once the case runs: `needs` skipped it otherwise. */
const bound = (store: ApiKeyStore) =>
	store as Required<
		Pick<ApiKeyStore, 'listBoundApiKeys' | 'revokeBoundApiKeys'>
	> &
		ApiKeyStore;

const workspace = (id: string): ApiKeyBound => ({ type: 'workspace', id });

export const apiKeyBoundCases: readonly ApiKeyCase[] = [
	{
		id: 'apiKeys.bound.insert',
		group,
		needs,
		name: 'a store with the bound capability answers scopes and bound verbatim',
		async run({ store }) {
			const key = apiKey({
				scopes: ['mcp:read', 'mcp:write'],
				bound: workspace('w1'),
			});
			await store.insertApiKey(key);

			equal(
				await store.findApiKey(key.id),
				key,
				'findApiKey: the scopes and the bound object as written',
			);
			const unscoped = apiKey();
			await store.insertApiKey(unscoped);
			equal(
				await store.findApiKey(unscoped.id),
				unscoped,
				'findApiKey: a key without scopes or bound is answered without them',
			);
		},
	},
	{
		id: 'apiKeys.bound.list',
		group,
		needs,
		name: 'listBoundApiKeys pages the keys bound to one object in id order, whoever holds them and whatever their state',
		async run({ store }) {
			const s = bound(store);
			const ids = [mintId(), mintId(), mintId()].sort();
			const [a, b, c] = ids as [string, string, string];
			// Inserted out of order, by two users, one revoked.
			await store.insertApiKey(apiKey({ id: c, bound: workspace('w1') }));
			await store.insertApiKey(apiKey({ id: a, bound: workspace('w1') }));
			await store.insertApiKey(apiKey({ id: b, bound: workspace('w1') }));
			await store.revokeApiKey(b, at('2026-03-01T00:00:00.000Z'));
			// Another id, another type with the same id, and no binding at all.
			await store.insertApiKey(apiKey({ bound: workspace('w2') }));
			await store.insertApiKey(
				apiKey({ bound: { type: 'account', id: 'w1' } }),
			);
			await store.insertApiKey(apiKey());

			const first = await s.listBoundApiKeys(workspace('w1'), {
				first: 2,
				after: null,
			});
			equal(
				first.items.map((key) => key.id),
				[a, b],
				'listBoundApiKeys: the first page, revoked keys included',
			);
			equal(first.nextCursor, b, 'listBoundApiKeys: nextCursor is the last id');
			const second = await s.listBoundApiKeys(workspace('w1'), {
				first: 2,
				after: first.nextCursor,
			});
			equal(
				second.items.map((key) => key.id),
				[c],
				'listBoundApiKeys: the second page',
			);
			equal(
				second.nextCursor,
				null,
				'listBoundApiKeys: no cursor on the last page',
			);
			equal(
				await s.listBoundApiKeys(workspace('nothing'), {
					first: 10,
					after: null,
				}),
				{ items: [], nextCursor: null },
				'listBoundApiKeys: an object without keys has an empty page, never null',
			);
		},
	},
	{
		id: 'apiKeys.bound.revoke',
		group,
		needs,
		name: 'revokeBoundApiKeys revokes one user’s standing keys bound to one object, keeps earlier revokedAt, and counts what it revoked',
		async run({ store }) {
			const s = bound(store);
			const userId = mintId();
			const mine = [
				apiKey({ userId, bound: workspace('w1') }),
				apiKey({ userId, bound: workspace('w1') }),
			];
			const already = apiKey({ userId, bound: workspace('w1') });
			const elsewhere = apiKey({ userId, bound: workspace('w2') });
			const unbound = apiKey({ userId });
			const theirs = apiKey({ bound: workspace('w1') });
			for (const key of [...mine, already, elsewhere, unbound, theirs]) {
				await store.insertApiKey(key);
			}
			const earlier = at('2026-05-01T00:00:00.000Z');
			const now = at('2026-06-01T00:00:00.000Z');
			await store.revokeApiKey(already.id, earlier);

			equal(
				await s.revokeBoundApiKeys(userId, workspace('w1'), now),
				2,
				'revokeBoundApiKeys: counts the keys it revoked, not the ones already revoked',
			);
			equal(
				(await store.findApiKey(mine[0]?.id ?? ''))?.revokedAt,
				now,
				'revokeBoundApiKeys: a standing key is revoked at the instant given',
			);
			equal(
				(await store.findApiKey(already.id))?.revokedAt,
				earlier,
				'revokeBoundApiKeys: an earlier revokedAt is kept',
			);
			for (const [key, what] of [
				[elsewhere, 'a key bound to another object'],
				[unbound, 'an unbound key'],
				[theirs, 'another user’s key'],
			] as const) {
				equal(
					(await store.findApiKey(key.id))?.revokedAt,
					null,
					`revokeBoundApiKeys: ${what} stands`,
				);
			}
			equal(
				await s.revokeBoundApiKeys(userId, workspace('w1'), now),
				0,
				'revokeBoundApiKeys replayed answers 0, not a failure',
			);
		},
	},
];
