import { mintId } from '../../../../ids/id';
import { equal, isNull, ok } from '../../../assert';
import type { ApiKeyCase } from '../../types';
import { at, group, service, unchanged, update } from './helpers';

export const apiKeyUpdateConditionalCases: readonly ApiKeyCase[] = [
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
				update(store).call(store, key.id, {
					replacedBy: first,
					name: 'first',
				}),
				update(store).call(store, key.id, {
					replacedBy: second,
					name: 'second',
				}),
			]);
			const winners = answers.filter((answer) => answer !== null);
			equal(winners.length, 1, 'updateApiKey: exactly one call wrote');
			const stored = await store.findApiKey(key.id);
			equal(
				stored?.replacedBy,
				winners[0]?.replacedBy,
				'findApiKey: replacedBy is the winner’s',
			);
			equal(
				stored?.name,
				winners[0]?.name,
				'findApiKey: name is the winner’s, the loser wrote nothing',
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
