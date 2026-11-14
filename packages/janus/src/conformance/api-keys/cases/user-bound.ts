import type { ApiKeyBound, ApiKeyStore } from '../../../auth/port/types';
import { mintId } from '../../../ids/id';
import { equal } from '../../assert';
import { apiKey } from '../fixtures';
import type { ApiKeyCase } from '../types';

const group = 'apiKeys';
const needs = ['bound', 'userBound'] as const;
const at = (iso: string) => new Date(iso);

/** The `userBound` capability's method, present once the case runs: `needs` skipped it otherwise. */
const userBound = (store: ApiKeyStore) =>
	store as Required<Pick<ApiKeyStore, 'listUserBoundApiKeys'>> & ApiKeyStore;

const workspace = (id: string): ApiKeyBound => ({ type: 'workspace', id });

export const apiKeyUserBoundCases: readonly ApiKeyCase[] = [
	{
		id: 'apiKeys.userBound.list',
		group,
		needs,
		name: 'listUserBoundApiKeys pages one user’s keys bound to one object in id order, whatever their state',
		async run({ store }) {
			const s = userBound(store);
			const userId = mintId();
			const [a, b, c] = [mintId(), mintId(), mintId()].sort() as [
				string,
				string,
				string,
			];
			// Inserted out of order, one revoked, one lapsed.
			await store.insertApiKey(
				apiKey({ id: c, userId, bound: workspace('w1') }),
			);
			await store.insertApiKey(
				apiKey({
					id: a,
					userId,
					bound: workspace('w1'),
					expiresAt: at('2020-01-01T00:00:00.000Z'),
				}),
			);
			await store.insertApiKey(
				apiKey({ id: b, userId, bound: workspace('w1') }),
			);
			await store.revokeApiKey(b, at('2026-03-01T00:00:00.000Z'));
			// Another object, another type with the same id, no binding, and
			// another user's key bound to the same object.
			await store.insertApiKey(apiKey({ userId, bound: workspace('w2') }));
			await store.insertApiKey(
				apiKey({ userId, bound: { type: 'account', id: 'w1' } }),
			);
			await store.insertApiKey(apiKey({ userId }));
			await store.insertApiKey(apiKey({ bound: workspace('w1') }));

			const first = await s.listUserBoundApiKeys(userId, workspace('w1'), {
				first: 2,
				after: null,
			});
			equal(
				first.items.map((key) => key.id),
				[a, b],
				'listUserBoundApiKeys: the first page, revoked and lapsed keys included, no other user’s key',
			);
			equal(
				first.nextCursor,
				b,
				'listUserBoundApiKeys: nextCursor is the last id',
			);
			const second = await s.listUserBoundApiKeys(userId, workspace('w1'), {
				first: 2,
				after: first.nextCursor,
			});
			equal(
				second.items.map((key) => key.id),
				[c],
				'listUserBoundApiKeys: the second page',
			);
			equal(
				second.nextCursor,
				null,
				'listUserBoundApiKeys: no cursor on the last page',
			);
		},
	},
	{
		id: 'apiKeys.userBound.unbound',
		group,
		needs,
		name: 'listUserBoundApiKeys with null pages only the user’s unbound keys',
		async run({ store }) {
			const s = userBound(store);
			const userId = mintId();
			const [a, b, c] = [mintId(), mintId(), mintId()].sort() as [
				string,
				string,
				string,
			];
			await store.insertApiKey(apiKey({ id: c, userId }));
			await store.insertApiKey(apiKey({ id: a, userId }));
			await store.insertApiKey(apiKey({ id: b, userId }));
			await store.insertApiKey(apiKey({ userId, bound: workspace('w1') }));
			await store.insertApiKey(apiKey());

			const first = await s.listUserBoundApiKeys(userId, null, {
				first: 2,
				after: null,
			});
			equal(
				first.items.map((key) => key.id),
				[a, b],
				'listUserBoundApiKeys(null): the user’s unbound keys only, in id order',
			);
			equal(first.nextCursor, b, 'listUserBoundApiKeys(null): nextCursor');
			const second = await s.listUserBoundApiKeys(userId, null, {
				first: 2,
				after: first.nextCursor,
			});
			equal(
				[second.items.map((key) => key.id), second.nextCursor],
				[[c], null],
				'listUserBoundApiKeys(null): the second page',
			);
		},
	},
	{
		id: 'apiKeys.userBound.none',
		group,
		needs,
		name: 'listUserBoundApiKeys answers an empty page, never null, for nothing bound and for an unknown cursor',
		async run({ store }) {
			const s = userBound(store);
			const userId = mintId();
			const key = apiKey({ userId, bound: workspace('w1') });
			await store.insertApiKey(key);
			const empty = { items: [], nextCursor: null };

			equal(
				await s.listUserBoundApiKeys(userId, workspace('nothing'), {
					first: 10,
					after: null,
				}),
				empty,
				'listUserBoundApiKeys: an object the user has no key for',
			);
			equal(
				await s.listUserBoundApiKeys(mintId(), workspace('w1'), {
					first: 10,
					after: null,
				}),
				empty,
				'listUserBoundApiKeys: a user without keys',
			);
			equal(
				await s.listUserBoundApiKeys(userId, null, {
					first: 10,
					after: null,
				}),
				empty,
				'listUserBoundApiKeys(null): a user with bound keys only',
			);
			const unknown = await s.listUserBoundApiKeys(userId, workspace('w1'), {
				first: 10,
				after: '00000000-0000-7000-8000-000000000000',
			});
			equal(
				unknown.items.map((found) => found.id),
				[key.id],
				'listUserBoundApiKeys: an after naming no stored key still pages',
			);
		},
	},
];
