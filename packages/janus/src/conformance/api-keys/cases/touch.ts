import { mintId } from '../../../ids/id';
import { equal } from '../../assert';
import { apiKey } from '../fixtures';
import type { ApiKeyCase } from '../types';

const group = 'apiKeys';
const at = (iso: string) => new Date(iso);

export const apiKeyTouchCases: readonly ApiKeyCase[] = [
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
				await store.touchApiKey(key.id, at('2026-04-01T14:00:00.000Z'), t3),
				false,
				'touchApiKey: a key last used exactly at staleBefore is left alone',
			);
			equal(
				(await store.findApiKey(key.id))?.lastUsedAt,
				t3,
				'touchApiKey: a key used exactly at staleBefore keeps its lastUsedAt',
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
];
