import type {
	ApiKeyBound,
	ApiKeyRecord,
	ApiKeyStore,
} from '../../../auth/port/types';
import { mintId } from '../../../ids/id';
import { equal, isNull, ok } from '../../assert';
import { apiKey } from '../fixtures';
import type { ApiKeyCase } from '../types';

const group = 'apiKeys';
const at = (iso: string) => new Date(iso);
const owner: ApiKeyBound = { type: 'account', id: 'a1' };

/** A standing service key that has been used and notified, so an update can be seen not to touch them. */
const service = (overrides: Partial<ApiKeyRecord> = {}) =>
	apiKey({
		userId: null,
		expiresAt: at('2027-01-01T00:00:00.000Z'),
		lastUsedAt: at('2026-02-01T00:00:00.000Z'),
		expiryNotifiedAt: at('2026-12-01T00:00:00.000Z'),
		scopes: ['mail:send'],
		bound: owner,
		details: { domains: ['example.org'] },
		...overrides,
	});

const update = (store: ApiKeyStore) =>
	store.updateApiKey as NonNullable<ApiKeyStore['updateApiKey']>;

/** The key as stored, which must still be `expected`: a refused update wrote nothing. */
async function unchanged(
	store: ApiKeyStore,
	expected: ApiKeyRecord,
	what: string,
): Promise<void> {
	equal(await store.findApiKey(expected.id), expected, what);
}

export const apiKeyUpdateCases: readonly ApiKeyCase[] = [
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
		id: 'apiKeys.update.missing',
		group,
		needs: 'update',
		name: 'updateApiKey answers null for a key that does not exist, and writes nothing',
		async run({ store }) {
			const other = service();
			await store.insertApiKey(other);

			isNull(
				await update(store).call(store, mintId(), { name: 'ghost' }),
				'updateApiKey: no such key',
			);
			await unchanged(store, other, 'findApiKey: the other key is as inserted');
		},
	},
	{
		id: 'apiKeys.update.revoked',
		group,
		needs: 'update',
		name: 'updateApiKey answers null for a revoked key, and writes nothing',
		async run({ store }) {
			const key = service();
			await store.insertApiKey(key);
			await store.revokeApiKey(key.id, at('2026-03-01T00:00:00.000Z'));
			const revoked = await store.findApiKey(key.id);

			isNull(
				await update(store).call(store, key.id, {
					name: 'late',
					expiresAt: at('2030-01-01T00:00:00.000Z'),
				}),
				'updateApiKey: a revoked key is not updated',
			);
			equal(
				await store.findApiKey(key.id),
				revoked,
				'findApiKey: the revoked key is as it was',
			);
		},
	},
	{
		id: 'apiKeys.update.replaced',
		group,
		needs: 'update',
		name: 'updateApiKey answers null for a key that has a replacedBy, and writes nothing',
		async run({ store }) {
			const key = service();
			await store.insertApiKey(key);
			const successor = mintId();
			ok(
				(await update(store).call(store, key.id, { replacedBy: successor })) !==
					null,
				'updateApiKey: the first replacedBy writes',
			);
			const replaced = await store.findApiKey(key.id);

			isNull(
				await update(store).call(store, key.id, { name: 'late' }),
				'updateApiKey: a replaced key is not updated',
			);
			isNull(
				await update(store).call(store, key.id, { replacedBy: mintId() }),
				'updateApiKey: a replaced key is not replaced again',
			);
			equal(
				await store.findApiKey(key.id),
				replaced,
				'findApiKey: the replaced key is as it was',
			);
		},
	},
	{
		id: 'apiKeys.update.race',
		group,
		needs: 'update',
		name: 'of concurrent updates setting replacedBy, exactly one answers a record',
		async run({ store }) {
			const key = service();
			await store.insertApiKey(key);
			const first = mintId();
			const second = mintId();

			const answers = await Promise.all([
				update(store).call(store, key.id, { replacedBy: first }),
				update(store).call(store, key.id, { replacedBy: second }),
			]);
			const winners = answers.filter((answer) => answer !== null);
			equal(winners.length, 1, 'updateApiKey: exactly one call wrote');
			const stored = await store.findApiKey(key.id);
			equal(
				stored?.replacedBy,
				winners[0]?.replacedBy,
				'findApiKey: replacedBy is the winner’s',
			);
		},
	},
	{
		id: 'apiKeys.update.revoke-in-overlap',
		group,
		needs: 'update',
		name: 'a replaced key can still be revoked and touched: revokeApiKey and touchApiKey write on it',
		async run({ store }) {
			const key = service({ lastUsedAt: null });
			await store.insertApiKey(key);
			await update(store).call(store, key.id, { replacedBy: mintId() });

			equal(
				await store.touchApiKey(
					key.id,
					at('2026-05-01T00:00:00.000Z'),
					at('2026-05-01T00:00:00.000Z'),
				),
				true,
				'touchApiKey: writes on a replaced key',
			);
			equal(
				(await store.findApiKey(key.id))?.lastUsedAt,
				at('2026-05-01T00:00:00.000Z'),
				'findApiKey: lastUsedAt moved',
			);
			equal(
				await store.revokeApiKey(key.id, at('2026-06-01T00:00:00.000Z')),
				true,
				'revokeApiKey: true on a replaced key',
			);
			const found = await store.findApiKey(key.id);
			equal(
				found?.revokedAt,
				at('2026-06-01T00:00:00.000Z'),
				'findApiKey: revokedAt set',
			);
			ok(found?.replacedBy !== undefined, 'findApiKey: replacedBy is kept');
		},
	},
];
