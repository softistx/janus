import type { ApiKeyRecord } from '../../../../auth/port/types';
import { mintId } from '../../../../ids/id';
import { equal, ok } from '../../../assert';
import type { ApiKeyCase } from '../../types';
import { at, group, service, update } from './helpers';

export const apiKeyUpdateFieldCases: readonly ApiKeyCase[] = [
	{
		id: 'apiKeys.update.fields',
		group,
		needs: 'update',
		name: 'updateApiKey changes name, scopes and details, answers the record as written, and touches nothing else',
		async run({ store }) {
			const key = service();
			await store.insertApiKey(key);

			const written = await update(store).call(store, key.id, {
				name: 'renamed',
				scopes: ['mail:send', 'mail:read'],
				details: { domains: ['example.com'] },
			});
			const expected: ApiKeyRecord = {
				...key,
				name: 'renamed',
				scopes: ['mail:send', 'mail:read'],
				details: { domains: ['example.com'] },
			};
			equal(written, expected, 'updateApiKey: the record as written');
			equal(
				await store.findApiKey(key.id),
				expected,
				'findApiKey: secretHash, userId, bound, createdAt, lastUsedAt, revokedAt, expiresAt and expiryNotifiedAt are as inserted',
			);

			const partial = await update(store).call(store, key.id, {
				name: 'again',
			});
			equal(
				partial,
				{ ...expected, name: 'again' },
				'updateApiKey: a field the patch leaves out stays',
			);
			const empty = await update(store).call(store, key.id, {});
			equal(
				empty,
				{ ...expected, name: 'again' },
				'updateApiKey: an empty patch answers the key as it is',
			);
		},
	},
	{
		id: 'apiKeys.update.details-cleared',
		group,
		needs: 'update',
		name: 'updateApiKey with details null removes them: the record has none',
		async run({ store }) {
			const key = service();
			await store.insertApiKey(key);

			const written = await update(store).call(store, key.id, {
				details: null,
			});
			ok(
				written !== null && written.details === undefined,
				'updateApiKey: the answered record has no details',
			);
			const found = await store.findApiKey(key.id);
			ok(
				found !== null && found.details === undefined,
				'findApiKey: the stored record has no details',
			);
			equal(found?.name, key.name, 'findApiKey: the rest stays');
		},
	},
	{
		id: 'apiKeys.update.expires',
		group,
		needs: 'update',
		name: 'updateApiKey sets expiresAt (from null to a date) and replacedBy, and stores them',
		async run({ store }) {
			const key = service({ expiresAt: null });
			await store.insertApiKey(key);
			const lapse = at('2026-08-01T00:00:00.000Z');
			const successor = mintId();

			const written = await update(store).call(store, key.id, {
				expiresAt: lapse,
				replacedBy: successor,
			});
			const expected: ApiKeyRecord = {
				...key,
				expiresAt: lapse,
				replacedBy: successor,
			};
			equal(written, expected, 'updateApiKey: expiresAt and replacedBy set');
			equal(
				await store.findApiKey(key.id),
				expected,
				'findApiKey: both are stored',
			);
		},
	},
	{
		id: 'apiKeys.update.expires-cleared',
		group,
		needs: 'update',
		name: 'updateApiKey with expiresAt null makes a key with an expiry stand until revoked',
		async run({ store }) {
			const key = service();
			await store.insertApiKey(key);

			const written = await update(store).call(store, key.id, {
				expiresAt: null,
			});
			equal(written?.expiresAt, null, 'updateApiKey: expiresAt is null');
			equal(
				(await store.findApiKey(key.id))?.expiresAt,
				null,
				'findApiKey: the stored expiresAt is null',
			);
		},
	},
];
