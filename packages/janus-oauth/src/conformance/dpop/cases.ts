import { JanusError, StoreFailure } from '@softistx/janus';
import { replayKey } from '../../dpop/replay';
import { equal, isOurs, rejects } from '../assert';
import type { DPoPReplayCase, DPoPReplayContext } from './types';

const MINUTE = 60_000;
const until = (context: DPoPReplayContext, ms: number): Date =>
	new Date(context.now().getTime() + ms);

export const dpopReplayCases: readonly DPoPReplayCase[] = [
	{
		id: 'replay.firstUse',
		group: 'replay',
		name: 'spends a key once: true the first time, false the second',
		async run(context) {
			const key = replayKey('jkt', 'jti-1');
			const expiresAt = until(context, MINUTE);
			equal(await context.cache.spend(key, expiresAt), true, 'first spend');
			equal(await context.cache.spend(key, expiresAt), false, 'second spend');
			equal(await context.cache.spend(key, expiresAt), false, 'third spend');
		},
	},
	{
		id: 'replay.independent',
		group: 'replay',
		name: 'keeps keys apart: spending one leaves another unspent',
		async run(context) {
			const expiresAt = until(context, MINUTE);
			equal(await context.cache.spend('a', expiresAt), true, 'key a');
			equal(await context.cache.spend('b', expiresAt), true, 'key b');
			equal(await context.cache.spend('a', expiresAt), false, 'key a again');
		},
	},
	{
		id: 'replay.concurrent',
		group: 'replay',
		name: 'lets exactly one of several simultaneous spends win',
		async run(context) {
			const expiresAt = until(context, MINUTE);
			const results = await Promise.all(
				Array.from({ length: 8 }, () => context.cache.spend('race', expiresAt)),
			);
			equal(
				results.filter(Boolean).length,
				1,
				'exactly one concurrent spend answers true',
			);
		},
	},
	{
		id: 'replay.lapsed',
		group: 'replay',
		name: 'accepts a key again once its expiry has passed',
		async run(context) {
			equal(
				await context.cache.spend('k', until(context, MINUTE)),
				true,
				'first',
			);
			equal(
				await context.cache.spend('k', until(context, MINUTE)),
				false,
				'held',
			);
			await context.advance(2 * MINUTE);
			equal(
				await context.cache.spend('k', until(context, MINUTE)),
				true,
				'after the expiry',
			);
		},
	},
];

export const dpopReplayOutageCases: readonly DPoPReplayCase[] = [
	{
		id: 'outage.spend',
		group: 'outage',
		name: 'spend rejects when the cache cannot answer: never true, never false',
		needs: 'faults',
		async run({ cache, faults, now }) {
			await faults?.fail();
			const error = await rejects(
				cache.spend('k', new Date(now().getTime() + MINUTE)),
				'spend under an outage should reject',
			);
			if (
				error instanceof JanusError ||
				(error as { name?: unknown })?.name === 'StoreFailure'
			) {
				isOurs(error, StoreFailure, 'StoreFailure', 'spend under an outage');
			}
		},
	},
];
