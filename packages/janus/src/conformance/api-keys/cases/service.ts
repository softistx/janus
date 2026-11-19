import type { ApiKeyBound, ApiKeyStore } from '../../../auth/port/types';
import { mintId } from '../../../ids/id';
import { equal } from '../../assert';
import { apiKey } from '../fixtures';
import type { ApiKeyCase } from '../types';

const group = 'apiKeys';
const at = (iso: string) => new Date(iso);
const owner: ApiKeyBound = { type: 'account', id: 'a1' };

/** A service key: no user, bound to `owner`, scoped, and by default never expiring. */
const service = (overrides: Parameters<typeof apiKey>[0] = {}) =>
	apiKey({
		userId: null,
		expiresAt: null,
		scopes: ['mail:send'],
		bound: owner,
		details: { domains: ['example.org'] },
		...overrides,
	});

const bound = (store: ApiKeyStore) =>
	store as Required<
		Pick<ApiKeyStore, 'listBoundApiKeys' | 'revokeBoundApiKeys'>
	> &
		ApiKeyStore;

export const apiKeyServiceCases: readonly ApiKeyCase[] = [
	{
		id: 'apiKeys.service.insert',
		group,
		needs: 'bound',
		name: 'a service key (no user, no expiry, scopes, owner and details) is answered verbatim',
		async run({ store }) {
			const key = service();
			await store.insertApiKey(key);
			equal(
				await store.findApiKey(key.id),
				key,
				'findApiKey: userId and expiresAt are null, details as written',
			);
			const lapsing = service({ expiresAt: at('2027-01-01T00:00:00.000Z') });
			await store.insertApiKey(lapsing);
			equal(
				await store.findApiKey(lapsing.id),
				lapsing,
				'findApiKey: a service key with an expiry keeps it',
			);
		},
	},
	{
		id: 'apiKeys.service.list',
		group,
		needs: 'bound',
		name: 'a service key is listed with its owner, and in no user listing',
		async run({ store }) {
			const s = bound(store);
			const user = mintId();
			const held = apiKey({ userId: user, bound: owner });
			const key = service();
			await store.insertApiKey(held);
			await store.insertApiKey(key);

			const page = await s.listBoundApiKeys(owner, { first: 10, after: null });
			equal(
				page.items.map((item) => item.id).sort(),
				[held.id, key.id].sort(),
				'listBoundApiKeys: the user key and the service key of the object',
			);
			const listed = await store.listUserApiKeys(user, {
				first: 10,
				after: null,
			});
			equal(
				listed.items.map((item) => item.id),
				[held.id],
				'listUserApiKeys: only the user key',
			);
		},
	},
	{
		id: 'apiKeys.service.untouched',
		group,
		needs: 'bound',
		name: 'revoking or deleting a user’s keys, or the expired ones, leaves a service key standing',
		async run({ store }) {
			const user = mintId();
			const key = service();
			await store.insertApiKey(key);
			await store.insertApiKey(apiKey({ userId: user, bound: owner }));
			const when = at('2026-06-01T00:00:00.000Z');

			await store.revokeUserApiKeys(user, when);
			await bound(store).revokeBoundApiKeys(user, owner, when);
			await store.deleteUserApiKeys(user);
			if (store.deleteExpiredApiKeys !== undefined) {
				await store.deleteExpiredApiKeys(at('2099-01-01T00:00:00.000Z'));
			}
			equal(
				await store.findApiKey(key.id),
				key,
				'findApiKey: the service key is as inserted, never revoked nor deleted',
			);
		},
	},
	{
		id: 'apiKeys.service.never-expiring',
		group,
		needs: ['bound', 'expiryNotice'],
		name: 'a never-expiring service key is never listed as expiring',
		async run({ store }) {
			const key = service();
			await store.insertApiKey(key);
			const s = store as Required<Pick<ApiKeyStore, 'listExpiringApiKeys'>>;
			const page = await s.listExpiringApiKeys({
				now: at('2026-06-01T00:00:00.000Z'),
				before: at('2099-01-01T00:00:00.000Z'),
				first: 10,
				after: null,
			});
			equal(page.items.length, 0, 'listExpiringApiKeys: nothing');
		},
	},
	{
		id: 'apiKeys.service.revoke',
		group,
		needs: 'bound',
		name: 'a service key is revoked by id, keeping its first revokedAt',
		async run({ store }) {
			const key = service();
			await store.insertApiKey(key);
			equal(
				await store.revokeApiKey(key.id, at('2026-03-01T00:00:00.000Z')),
				true,
				'revokeApiKey: true',
			);
			await store.revokeApiKey(key.id, at('2026-04-01T00:00:00.000Z'));
			equal(
				(await store.findApiKey(key.id))?.revokedAt,
				at('2026-03-01T00:00:00.000Z'),
				'findApiKey: the first revokedAt',
			);
		},
	},
];
