import type { SigningKeyRecord } from '../../keys';
import { equal, ok } from '../assert';
import { at } from '../fixtures';
import { keyOf, statusOf } from './fixtures';
import type { SigningKeyStoreCase } from './types';

const group = 'keys';
const HOUR = 3_600_000;

/** The one-current, one-next, promote and order rules. */
export const ruleCases: readonly SigningKeyStoreCase[] = [
	{
		id: 'keys.oneCurrent',
		group,
		name: 'keeps at most one current key: of concurrent inserts, exactly one answers true',
		async run({ store }) {
			const answers = await Promise.all([
				store.insertKey(keyOf('a', 'current')),
				store.insertKey(keyOf('b', 'current')),
				store.insertKey(keyOf('c', 'current')),
			]);
			equal(answers.filter(Boolean).length, 1, 'one insert of three wins');
			equal(
				await store.insertKey(keyOf('d', 'current')),
				false,
				'a current key is held already',
			);
			equal((await store.findKeys(at(0))).length, 1, 'one key is stored');
		},
	},
	{
		id: 'keys.oneNext',
		group,
		name: 'keeps at most one next key: of concurrent inserts, exactly one answers true',
		async run({ store }) {
			const answers = await Promise.all([
				store.insertKey(keyOf('a', 'next')),
				store.insertKey(keyOf('b', 'next')),
				store.insertKey(keyOf('c', 'next')),
			]);
			equal(answers.filter(Boolean).length, 1, 'one insert of three wins');
			equal(
				await store.insertKey(keyOf('d', 'current')),
				true,
				'a current key fits beside the next one',
			);
			equal((await store.findKeys(at(0))).length, 2, 'two keys are stored');
		},
	},
	{
		id: 'keys.promoteRetiresAll',
		group,
		name: 'retires the current key on promote and leaves retired ones as they were',
		async run({ store }) {
			await store.insertKey(keyOf('old', 'current'));
			await store.retire('old', at(500), at(HOUR));
			await store.insertKey(keyOf('cur2', 'current'));
			await store.insertKey(keyOf('new', 'next'));
			equal(
				await store.promote('new', at(1_000), at(2 * HOUR)),
				true,
				'promote',
			);
			const keys = await store.findKeys(at(2_000));
			equal(
				statusOf(keys),
				{ old: 'retired', cur2: 'retired', new: 'current' },
				'statuses after promote',
			);
			equal(
				keys.find((key) => key.kid === 'cur2')?.publishUntil,
				at(2 * HOUR),
				'the retired current key records its publishUntil',
			);
		},
	},
	{
		id: 'keys.promoteWithoutCurrent',
		group,
		name: 'promotes a next key when there is no current key',
		async run({ store }) {
			await store.insertKey(keyOf('new', 'next'));
			equal(await store.promote('new', at(1_000), at(HOUR)), true, 'promote');
			equal(
				statusOf(await store.findKeys(at(2_000))),
				{ new: 'current' },
				'the key is current',
			);
		},
	},
	{
		id: 'keys.order',
		group,
		name: 'answers keys oldest first, whatever the order they were inserted in',
		async run({ store }) {
			await store.insertKey(keyOf('young', 'next', { createdAt: at(-1_000) }));
			await store.insertKey(keyOf('old', 'current', { createdAt: at(-9_000) }));
			equal(
				(await store.findKeys(at(0))).map((key) => key.kid),
				['old', 'young'],
				'findKeys order',
			);
		},
	},
	{
		id: 'keys.publicKeys',
		group,
		name: 'findPublicKeys answers the same keys as findKeys in the same order, with no private JWK',
		async run({ store }) {
			await store.insertKey(
				keyOf('gone', 'current', { createdAt: at(-9_000) }),
			);
			await store.retire('gone', at(1_000), at(HOUR));
			await store.insertKey(keyOf('cur', 'current', { createdAt: at(-5_000) }));
			await store.insertKey(keyOf('nxt', 'next', { createdAt: at(-1_000) }));
			for (const now of [at(HOUR - 1), at(HOUR)]) {
				const full = await store.findKeys(now);
				const published = await store.findPublicKeys(now);
				equal(
					published.map((key) => key.kid),
					full.map((key) => key.kid),
					'the same keys, the same order',
				);
				for (const [index, key] of published.entries()) {
					const { privateJwk: _private, ...expected } = full[
						index
					] as SigningKeyRecord;
					equal(key, expected, 'every field but the private JWK, as written');
					ok(
						!('privateJwk' in key) && !JSON.stringify(key).includes('"d":'),
						'findPublicKeys: no private material in a key',
					);
				}
			}
		},
	},
];
