import { mintId } from '../../../ids/id';
import { equal, isNull } from '../../assert';
import { apiKey } from '../fixtures';
import type { ApiKeyCase } from '../types';

const group = 'apiKeys';
const at = (iso: string) => new Date(iso);

export const apiKeyInsertCases: readonly ApiKeyCase[] = [
	{
		id: 'apiKeys.insert',
		group,
		name: 'insertApiKey stores a key that findApiKey answers verbatim, and null for an unknown id',
		async run({ store }) {
			const key = apiKey({ lastUsedAt: at('2026-02-01T00:00:00.000Z') });
			await store.insertApiKey(key);

			equal(
				await store.findApiKey(key.id),
				key,
				'findApiKey: the key as written',
			);
			isNull(
				await store.findApiKey(mintId()),
				'findApiKey: an unknown id is null, not undefined',
			);
		},
	},
	{
		id: 'apiKeys.insert.idempotent',
		group,
		name: 'insertApiKey is idempotent by id: a retry writes nothing and does not throw',
		async run({ store }) {
			const key = apiKey();
			await store.insertApiKey(key);
			await store.revokeApiKey(key.id, at('2026-03-01T00:00:00.000Z'));
			await store.insertApiKey({
				...key,
				name: 'replayed',
				secretHash: 'b'.repeat(64),
			});

			equal(
				await store.findApiKey(key.id),
				{ ...key, revokedAt: at('2026-03-01T00:00:00.000Z') },
				'insertApiKey replayed should leave the stored key untouched',
			);
		},
	},
	{
		id: 'apiKeys.list',
		group,
		name: 'listUserApiKeys pages one user’s keys in id order with a cursor, whatever their state, and leaves other users’ out',
		async run({ store }) {
			const userId = mintId();
			const ids = [mintId(), mintId(), mintId()].sort();
			// Inserted out of order: the page is id order, not insertion order.
			const [a, b, c] = ids as [string, string, string];
			await store.insertApiKey(apiKey({ id: c, userId }));
			await store.insertApiKey(apiKey({ id: a, userId }));
			await store.insertApiKey(apiKey({ id: b, userId }));
			await store.insertApiKey(apiKey({ userId: mintId() }));
			await store.revokeApiKey(b, at('2026-03-01T00:00:00.000Z'));

			const first = await store.listUserApiKeys(userId, {
				first: 2,
				after: null,
			});
			equal(
				first.items.map((key) => key.id),
				[a, b],
				'listUserApiKeys: the first page, revoked keys included',
			);
			equal(first.nextCursor, b, 'listUserApiKeys: nextCursor is the last id');

			const second = await store.listUserApiKeys(userId, {
				first: 2,
				after: first.nextCursor,
			});
			equal(
				second.items.map((key) => key.id),
				[c],
				'listUserApiKeys: the last page',
			);
			equal(
				second.nextCursor,
				null,
				'listUserApiKeys: the last page ends with null',
			);

			const exact = await store.listUserApiKeys(userId, {
				first: 3,
				after: null,
			});
			equal(
				exact.nextCursor,
				null,
				'listUserApiKeys: a page that ends exactly has no cursor',
			);

			equal(
				await store.listUserApiKeys(userId, { first: 5, after: c }),
				{ items: [], nextCursor: null },
				'listUserApiKeys: past the end is an empty page',
			);
			equal(
				await store.listUserApiKeys(mintId(), { first: 5, after: null }),
				{ items: [], nextCursor: null },
				'listUserApiKeys: a user without keys has an empty page, never null',
			);
		},
	},
	{
		id: 'apiKeys.list.after-unknown',
		group,
		name: 'listUserApiKeys with an after that names no stored key answers the keys past it in id order',
		async run({ store }) {
			const userId = mintId();
			const [a, b, c] = [mintId(), mintId(), mintId()].sort() as [
				string,
				string,
				string,
			];
			await store.insertApiKey(apiKey({ id: a, userId }));
			await store.insertApiKey(apiKey({ id: c, userId }));

			// `b` sorts between the two and was never stored.
			const page = await store.listUserApiKeys(userId, {
				first: 5,
				after: b,
			});

			equal(
				page.items.map((key) => key.id),
				[c],
				'listUserApiKeys: a cursor naming no stored key still pages past it',
			);
			equal(page.nextCursor, null, 'listUserApiKeys: and ends with null');
		},
	},
	{
		id: 'apiKeys.lapsed',
		group,
		name: 'a lapsed key is still found and listed: expiry is the core’s to read, not the store’s',
		async run({ store }) {
			const userId = mintId();
			const key = apiKey({
				userId,
				createdAt: at('2020-01-01T00:00:00.000Z'),
				expiresAt: at('2020-02-01T00:00:00.000Z'),
			});
			await store.insertApiKey(key);

			equal(
				await store.findApiKey(key.id),
				key,
				'findApiKey: a lapsed key is answered as written',
			);
			equal(
				(await store.listUserApiKeys(userId, { first: 5, after: null })).items,
				[key],
				'listUserApiKeys: a lapsed key is listed',
			);
		},
	},
];
