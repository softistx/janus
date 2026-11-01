import { mintId } from '../../../ids/id';
import { equal, isNull } from '../../assert';
import { apiKey } from '../fixtures';
import type { ApiKeyCase } from '../types';

const group = 'apiKeys';
const at = (iso: string) => new Date(iso);

export const apiKeyRevokeCases: readonly ApiKeyCase[] = [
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
