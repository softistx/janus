import { mintId } from '../../../ids/id';
import { equal, isNull } from '../../assert';
import { apiKey } from '../fixtures';
import type { ApiKeyCase } from '../types';

const group = 'apiKeys';
const needs = 'update';
const at = (iso: string) => new Date(iso);

export const apiKeyUpdateCases: readonly ApiKeyCase[] = [
	{
		id: 'apiKeys.update',
		group,
		needs,
		name: 'updateApiKey writes only the fields given and answers the key as stored',
		async run({ store }) {
			const key = apiKey({ scopes: ['read'], details: { label: 'a' } });
			await store.insertApiKey(key);
			const update = store.updateApiKey?.bind(store);
			if (update === undefined) throw new Error('updateApiKey is missing');

			const renamed = await update(key.id, { name: 'renamed' });
			equal(renamed?.name, 'renamed', 'updateApiKey: the new name');
			equal(renamed?.scopes, ['read'], 'updateApiKey: scopes untouched');
			equal(
				renamed?.details,
				{ label: 'a' },
				'updateApiKey: details untouched',
			);

			const edited = await update(key.id, {
				scopes: ['read', 'write'],
				details: { other: 1 },
			});
			equal(edited?.scopes, ['read', 'write'], 'updateApiKey: new scopes');
			equal(
				edited?.details,
				{ other: 1 },
				'updateApiKey: details replaced whole',
			);
			equal(edited?.name, 'renamed', 'updateApiKey: the name is kept');
			equal(
				(await store.findApiKey(key.id))?.scopes,
				['read', 'write'],
				'updateApiKey: stored',
			);
		},
	},
	{
		id: 'apiKeys.update.absent',
		group,
		needs,
		name: 'updateApiKey answers null for an unknown or a revoked key and writes nothing to a revoked one',
		async run({ store }) {
			const update = store.updateApiKey?.bind(store);
			if (update === undefined) throw new Error('updateApiKey is missing');
			isNull(
				await update(mintId(), { name: 'x' }),
				'updateApiKey: unknown key',
			);

			const key = apiKey();
			await store.insertApiKey(key);
			await store.revokeApiKey(key.id, at('2026-05-01T00:00:00.000Z'));
			isNull(await update(key.id, { name: 'x' }), 'updateApiKey: revoked key');
			equal(
				(await store.findApiKey(key.id))?.name,
				key.name,
				'updateApiKey: a revoked key is not written',
			);
		},
	},
	{
		id: 'apiKeys.update.replaced',
		group,
		needs,
		name: 'updateApiKey writes replacedBy once: the second rotation loses, and writes nothing of its patch; a replaced key takes no edit',
		async run({ store }) {
			const update = store.updateApiKey?.bind(store);
			if (update === undefined) throw new Error('updateApiKey is missing');
			const key = apiKey();
			await store.insertApiKey(key);
			const winner = mintId();
			const first = await update(key.id, {
				replacedBy: winner,
				expiresAt: at('2026-02-01T00:00:00.000Z'),
				expiryNotifiedAt: at('2026-01-15T00:00:00.000Z'),
			});
			equal(first?.replacedBy, winner, 'updateApiKey: replacedBy written');
			equal(
				first?.expiresAt,
				at('2026-02-01T00:00:00.000Z'),
				'updateApiKey: expiresAt written',
			);
			equal(
				first?.expiryNotifiedAt,
				at('2026-01-15T00:00:00.000Z'),
				'updateApiKey: expiryNotifiedAt written',
			);

			isNull(
				await update(key.id, {
					replacedBy: mintId(),
					expiresAt: at('2026-03-01T00:00:00.000Z'),
				}),
				'updateApiKey: a second replacedBy loses',
			);
			const stored = await store.findApiKey(key.id);
			equal(stored?.replacedBy, winner, 'updateApiKey: the winner stays');
			equal(
				stored?.expiresAt,
				at('2026-02-01T00:00:00.000Z'),
				'updateApiKey: nothing of the losing patch is written',
			);
			// An edit cannot land on a replaced key either.
			isNull(
				await update(key.id, { name: 'too late' }),
				'updateApiKey: a replaced key takes no edit',
			);
			equal(
				(await store.findApiKey(key.id))?.name,
				key.name,
				'updateApiKey: a replaced key keeps its name',
			);
		},
	},
	{
		id: 'apiKeys.update.race',
		group,
		needs,
		name: 'two concurrent updateApiKey calls with different replacedBy: exactly one writes',
		async run({ store }) {
			const update = store.updateApiKey?.bind(store);
			if (update === undefined) throw new Error('updateApiKey is missing');
			const key = apiKey();
			await store.insertApiKey(key);
			const ids = [mintId(), mintId()];
			const answers = await Promise.all(
				ids.map((replacedBy) => update(key.id, { replacedBy })),
			);
			equal(
				answers.filter((answer) => answer !== null).length,
				1,
				'updateApiKey: exactly one concurrent replacedBy wins',
			);
			const stored = await store.findApiKey(key.id);
			equal(
				ids.includes(stored?.replacedBy ?? ''),
				true,
				'updateApiKey: the stored replacedBy is the winner',
			);
			equal(
				answers.find((answer) => answer !== null)?.replacedBy,
				stored?.replacedBy,
				'updateApiKey: the winner answered what is stored',
			);
		},
	},
];
