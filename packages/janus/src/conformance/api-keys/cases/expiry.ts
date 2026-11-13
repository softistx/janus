import type { ApiKeyStore } from '../../../auth/port/types';
import { mintId } from '../../../ids/id';
import { equal } from '../../assert';
import { apiKey } from '../fixtures';
import type { ApiKeyCase } from '../types';

const group = 'apiKeys';
const needs = 'expiryNotice';
const at = (iso: string) => new Date(iso);

/** The `expiryNotice` capability's methods, present once the case runs. */
const expiry = (store: ApiKeyStore) =>
	store as Required<
		Pick<ApiKeyStore, 'listExpiringApiKeys' | 'markApiKeyExpiryNotified'>
	> &
		ApiKeyStore;

const now = at('2026-06-01T00:00:00.000Z');
const before = at('2026-06-08T00:00:00.000Z');

export const apiKeyExpiryCases: readonly ApiKeyCase[] = [
	{
		id: 'apiKeys.expiring',
		group,
		needs,
		name: 'listExpiringApiKeys pages the standing keys lapsing after now and by before, not yet notified, in id order',
		async run({ store }) {
			const s = expiry(store);
			const ids = [mintId(), mintId(), mintId()].sort();
			const [a, b, c] = ids as [string, string, string];
			await store.insertApiKey(apiKey({ id: c, expiresAt: before }));
			await store.insertApiKey(
				apiKey({ id: a, expiresAt: at('2026-06-01T00:00:00.001Z') }),
			);
			await store.insertApiKey(
				apiKey({ id: b, expiresAt: at('2026-06-03T00:00:00.000Z') }),
			);
			// Lapsed, too far, revoked, and already notified: none is listed.
			await store.insertApiKey(apiKey({ expiresAt: now }));
			await store.insertApiKey(
				apiKey({ expiresAt: at('2026-06-08T00:00:00.001Z') }),
			);
			const revoked = apiKey({ expiresAt: at('2026-06-02T00:00:00.000Z') });
			await store.insertApiKey(revoked);
			await store.revokeApiKey(revoked.id, at('2026-05-01T00:00:00.000Z'));
			await store.insertApiKey(
				apiKey({
					expiresAt: at('2026-06-02T00:00:00.000Z'),
					expiryNotifiedAt: at('2026-05-25T00:00:00.000Z'),
				}),
			);

			const first = await s.listExpiringApiKeys({
				now,
				before,
				first: 2,
				after: null,
			});
			equal(
				first.items.map((key) => key.id),
				[a, b],
				'listExpiringApiKeys: the first page',
			);
			equal(
				first.nextCursor,
				b,
				'listExpiringApiKeys: nextCursor is the last id',
			);
			const second = await s.listExpiringApiKeys({
				now,
				before,
				first: 2,
				after: first.nextCursor,
			});
			equal(
				second.items.map((key) => key.id),
				[c],
				'listExpiringApiKeys: the second page, a key lapsing at before included',
			);
			equal(
				second.nextCursor,
				null,
				'listExpiringApiKeys: no cursor on the last page',
			);
		},
	},
	{
		id: 'apiKeys.expiryNotified',
		group,
		needs,
		name: 'markApiKeyExpiryNotified writes once, keeps the first instant, and drops the key from listExpiringApiKeys',
		async run({ store }) {
			const s = expiry(store);
			const key = apiKey({ expiresAt: at('2026-06-03T00:00:00.000Z') });
			await store.insertApiKey(key);
			const first = at('2026-05-30T00:00:00.000Z');

			equal(
				await s.markApiKeyExpiryNotified(key.id, first),
				true,
				'markApiKeyExpiryNotified: a key not yet notified is written',
			);
			equal(
				await s.markApiKeyExpiryNotified(key.id, now),
				false,
				'markApiKeyExpiryNotified: a key already notified is left alone',
			);
			equal(
				(await store.findApiKey(key.id))?.expiryNotifiedAt,
				first,
				'markApiKeyExpiryNotified: the first instant is kept',
			);
			equal(
				(await s.listExpiringApiKeys({ now, before, first: 10, after: null }))
					.items,
				[],
				'listExpiringApiKeys: a notified key is left out',
			);
			equal(
				await s.markApiKeyExpiryNotified(mintId(), now),
				false,
				'markApiKeyExpiryNotified: an unknown key is false, not a failure',
			);
		},
	},
	{
		id: 'apiKeys.expiryNotified.concurrent',
		group,
		needs,
		name: 'markApiKeyExpiryNotified lets exactly one of concurrent calls win',
		async run({ store }) {
			const s = expiry(store);
			const key = apiKey();
			await store.insertApiKey(key);

			const answers = await Promise.all(
				Array.from({ length: 8 }, () =>
					s.markApiKeyExpiryNotified(key.id, now),
				),
			);
			equal(
				answers.filter(Boolean).length,
				1,
				'markApiKeyExpiryNotified: exactly one concurrent call answers true',
			);
		},
	},
];
