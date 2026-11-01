import { mintId } from '../../../ids/id';
import { equal, isNull } from '../../assert';
import { apiKey } from '../fixtures';
import type { ApiKeyCase } from '../types';

const group = 'apiKeys';
const at = (iso: string) => new Date(iso);

/** What the API key store keeps, answers and counts. */
export const apiKeyStoreCases: readonly ApiKeyCase[] = [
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
		id: 'apiKeys.touch',
		group,
		name: 'touchApiKey writes lastUsedAt only for a key never used or used before staleBefore, and answers whether it wrote',
		async run({ store }) {
			const key = apiKey();
			await store.insertApiKey(key);
			const t1 = at('2026-04-01T12:00:00.000Z');
			const t2 = at('2026-04-01T12:30:00.000Z');
			const t3 = at('2026-04-01T13:30:00.000Z');

			equal(
				await store.touchApiKey(key.id, t1, at('2026-04-01T11:00:00.000Z')),
				true,
				'touchApiKey: a key never used is written',
			);
			equal(
				(await store.findApiKey(key.id))?.lastUsedAt,
				t1,
				'touchApiKey: lastUsedAt is the instant given',
			);
			equal(
				await store.touchApiKey(key.id, t2, at('2026-04-01T11:30:00.000Z')),
				false,
				'touchApiKey: a key used at or after staleBefore is left alone',
			);
			equal(
				(await store.findApiKey(key.id))?.lastUsedAt,
				t1,
				'touchApiKey: a refused touch changes nothing',
			);
			equal(
				await store.touchApiKey(key.id, t3, at('2026-04-01T12:30:00.000Z')),
				true,
				'touchApiKey: a key last used before staleBefore is written',
			);
			equal(
				await store.touchApiKey(mintId(), t3, t3),
				false,
				'touchApiKey: an unknown key is false, not a failure',
			);
		},
	},
	{
		id: 'apiKeys.touch.concurrent',
		group,
		name: 'touchApiKey: of concurrent calls on a stale key exactly one answers true',
		async run({ store }) {
			const key = apiKey();
			await store.insertApiKey(key);
			const at1 = at('2026-04-01T12:00:00.000Z');
			const stale = at('2026-04-01T11:00:00.000Z');

			const results = await Promise.all(
				Array.from({ length: 10 }, () => store.touchApiKey(key.id, at1, stale)),
			);

			equal(
				results.filter(Boolean).length,
				1,
				'touchApiKey: exactly one of ten concurrent calls should have written',
			);
		},
	},
	{
		id: 'apiKeys.touch.revoked',
		group,
		name: 'touchApiKey never writes a revoked key',
		async run({ store }) {
			const key = apiKey();
			await store.insertApiKey(key);
			await store.revokeApiKey(key.id, at('2026-04-01T00:00:00.000Z'));

			equal(
				await store.touchApiKey(
					key.id,
					at('2026-04-02T00:00:00.000Z'),
					at('2026-04-03T00:00:00.000Z'),
				),
				false,
				'touchApiKey: a revoked key is false',
			);
			equal(
				(await store.findApiKey(key.id))?.lastUsedAt,
				null,
				'touchApiKey: a revoked key stays unused',
			);
		},
	},
	{
		id: 'apiKeys.revoke',
		group,
		name: 'revokeApiKey answers whether the key exists and keeps the first revokedAt',
		async run({ store }) {
			const key = apiKey();
			await store.insertApiKey(key);
			const first = at('2026-05-01T00:00:00.000Z');

			equal(
				await store.revokeApiKey(key.id, first),
				true,
				'revokeApiKey: a standing key',
			);
			equal(
				await store.revokeApiKey(key.id, at('2026-06-01T00:00:00.000Z')),
				true,
				'revokeApiKey: a key already revoked still exists',
			);
			equal(
				(await store.findApiKey(key.id))?.revokedAt,
				first,
				'revokeApiKey: the first revokedAt is kept',
			);
			equal(
				await store.revokeApiKey(mintId(), first),
				false,
				'revokeApiKey: an unknown key is false, not a failure',
			);
		},
	},
	{
		id: 'apiKeys.revokeUser',
		group,
		name: 'revokeUserApiKeys revokes only that user’s standing keys, keeps earlier revokedAt, and counts what this call revoked',
		async run({ store }) {
			const userId = mintId();
			const already = apiKey({ userId });
			const standing = [apiKey({ userId }), apiKey({ userId })];
			const other = apiKey();
			for (const key of [already, ...standing, other])
				await store.insertApiKey(key);
			const earlier = at('2026-05-01T00:00:00.000Z');
			await store.revokeApiKey(already.id, earlier);

			equal(
				await store.revokeUserApiKeys(userId, at('2026-06-01T00:00:00.000Z')),
				2,
				'revokeUserApiKeys: counts the keys it revoked, not the ones already revoked',
			);
			equal(
				(await store.findApiKey(already.id))?.revokedAt,
				earlier,
				'revokeUserApiKeys: an earlier revokedAt is kept',
			);
			equal(
				(await store.findApiKey(standing[0]?.id ?? ''))?.revokedAt,
				at('2026-06-01T00:00:00.000Z'),
				'revokeUserApiKeys: a standing key is revoked at the instant given',
			);
			equal(
				(await store.findApiKey(other.id))?.revokedAt,
				null,
				'revokeUserApiKeys: another user’s key stands',
			);
			equal(
				await store.revokeUserApiKeys(userId, at('2026-07-01T00:00:00.000Z')),
				0,
				'revokeUserApiKeys replayed answers 0, not a failure',
			);
		},
	},
	{
		id: 'apiKeys.deleteUser',
		group,
		name: 'deleteUserApiKeys deletes every key of that user, revoked or not, and counts them',
		async run({ store }) {
			const userId = mintId();
			const keys = [apiKey({ userId }), apiKey({ userId })];
			const other = apiKey();
			for (const key of [...keys, other]) await store.insertApiKey(key);
			await store.revokeApiKey(
				keys[0]?.id ?? '',
				at('2026-05-01T00:00:00.000Z'),
			);

			equal(
				await store.deleteUserApiKeys(userId),
				2,
				'deleteUserApiKeys: how many it deleted',
			);
			isNull(
				await store.findApiKey(keys[1]?.id ?? ''),
				'deleteUserApiKeys: the key is gone',
			);
			equal(
				(await store.findApiKey(other.id))?.id,
				other.id,
				'deleteUserApiKeys: another user’s key stays',
			);
			equal(
				await store.deleteUserApiKeys(userId),
				0,
				'deleteUserApiKeys replayed answers 0, not a failure',
			);
		},
	},
	{
		id: 'apiKeys.deleteExpired',
		group,
		name: 'deleteExpiredApiKeys deletes the keys whose expiresAt is at or before the instant, and counts them',
		async run({ store }) {
			if (store.deleteExpiredApiKeys === undefined) return;
			const before = at('2026-08-01T00:00:00.000Z');
			const lapsed = apiKey({ expiresAt: before });
			const older = apiKey({ expiresAt: at('2026-07-01T00:00:00.000Z') });
			const live = apiKey({ expiresAt: at('2026-08-01T00:00:00.001Z') });
			for (const key of [lapsed, older, live]) await store.insertApiKey(key);

			equal(
				await store.deleteExpiredApiKeys(before),
				2,
				'deleteExpiredApiKeys: how many it deleted',
			);
			isNull(
				await store.findApiKey(lapsed.id),
				'deleteExpiredApiKeys: a lapsed key is gone',
			);
			equal(
				(await store.findApiKey(live.id))?.id,
				live.id,
				'deleteExpiredApiKeys: a live key stays',
			);
		},
	},
];
