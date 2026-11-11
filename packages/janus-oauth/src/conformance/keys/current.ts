import { equal } from '../assert';
import { at } from '../fixtures';
import { keyOf } from './fixtures';
import type { SigningKeyStoreCase } from './types';

const group = 'keys';
const HOUR = 3_600_000;

/** `findCurrentKey`: the one key signing reads, with its private JWK. */
export const currentKeyCases: readonly SigningKeyStoreCase[] = [
	{
		id: 'keys.currentAbsent',
		group,
		name: 'findCurrentKey answers null, not [] or a throw, when no key is current',
		async run({ store }) {
			equal(await store.findCurrentKey(at(0)), null, 'an empty store');
			await store.insertKey(keyOf('nxt', 'next'));
			equal(await store.findCurrentKey(at(0)), null, 'a next key only');
		},
	},
	{
		id: 'keys.currentKey',
		group,
		name: 'findCurrentKey answers the current key as findKeys does, private JWK included',
		async run({ store }) {
			await store.insertKey(keyOf('cur', 'current'));
			await store.insertKey(keyOf('nxt', 'next'));
			const expected = (await store.findKeys(at(0))).find(
				(key) => key.status === 'current',
			);
			equal(expected?.kid, 'cur', 'findKeys holds the current key');
			equal(
				await store.findCurrentKey(at(0)),
				expected,
				'the same record, private JWK verbatim',
			);
			equal(await store.findCurrentKey(at(-HOUR)), expected, 'whatever now');
		},
	},
	{
		id: 'keys.currentPromoted',
		group,
		name: 'findCurrentKey follows a promote, and answers null once the current key is retired',
		async run({ store }) {
			await store.insertKey(keyOf('old', 'current'));
			await store.insertKey(keyOf('new', 'next'));
			equal((await store.findCurrentKey(at(0)))?.kid, 'old', 'before promote');
			await store.promote('new', at(1_000), at(HOUR));
			const promoted = await store.findCurrentKey(at(2_000));
			equal(promoted?.kid, 'new', 'after promote');
			equal(promoted?.activatedAt, at(1_000), 'the promotion is recorded');
			await store.retire('new', at(3_000), at(HOUR));
			equal(await store.findCurrentKey(at(4_000)), null, 'after retire');
		},
	},
];
