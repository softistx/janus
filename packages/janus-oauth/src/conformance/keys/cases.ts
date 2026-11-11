import { equal, ok } from '../assert';
import { at } from '../fixtures';
import { keyOf, statusOf } from './fixtures';
import type { SigningKeyStoreCase } from './types';

const group = 'keys';
const HOUR = 3_600_000;

export const signingKeyCases: readonly SigningKeyStoreCase[] = [
	{
		id: 'keys.roundTrip',
		group,
		name: 'answers a key as written: both JWKs verbatim, dates to the millisecond',
		async run({ store }) {
			const key = keyOf('k1', 'next');
			await store.insertKey(key);
			const [found] = await store.findKeys(at(0));
			equal(found, key, 'findKeys answers the key as written');
			ok(
				found?.createdAt instanceof Date && found.activateAt instanceof Date,
				'findKeys: createdAt and activateAt are Dates, not strings or numbers',
			);
		},
	},
	{
		id: 'keys.absent',
		group,
		name: 'answers [] for a store with no key, and false for a key that does not exist',
		async run({ store }) {
			equal(await store.findKeys(at(0)), [], 'findKeys of an empty store');
			equal(
				await store.promote('nobody', at(0), at(HOUR)),
				false,
				'promote of a stranger',
			);
			equal(
				await store.retire('nobody', at(0), at(HOUR)),
				false,
				'retire of a stranger',
			);
		},
	},
	{
		id: 'keys.insertIdempotent',
		group,
		name: 'leaves a key as it is when its kid is inserted again',
		async run({ store }) {
			equal(
				await store.insertKey(keyOf('k1', 'current')),
				true,
				'first insert',
			);
			equal(await store.insertKey(keyOf('k1', 'next')), false, 'same kid');
			const keys = await store.findKeys(at(0));
			equal(keys.length, 1, 'one key after two inserts of one kid');
			equal(keys[0]?.status, 'current', 'the first insert stands');
		},
	},
	{
		id: 'keys.promote',
		group,
		name: 'promotes the next key and retires the current one in one step',
		async run({ store }) {
			await store.insertKey(keyOf('old', 'current'));
			await store.insertKey(keyOf('new', 'next'));
			equal(await store.promote('new', at(1_000), at(HOUR)), true, 'promote');
			const keys = await store.findKeys(at(2_000));
			equal(
				statusOf(keys),
				{ old: 'retired', new: 'current' },
				'statuses after promote',
			);
			const old = keys.find((key) => key.kid === 'old');
			equal(old?.retiredAt, at(1_000), 'the old key records when it retired');
			equal(
				old?.publishUntil,
				at(HOUR),
				'the old key records its publishUntil',
			);
			equal(
				keys.find((key) => key.kid === 'new')?.activatedAt,
				at(1_000),
				'the new key records when it became current',
			);
		},
	},
	{
		id: 'keys.promoteOnce',
		group,
		name: 'promotes a next key once: a second or a concurrent promote answers false and writes nothing',
		async run({ store }) {
			await store.insertKey(keyOf('old', 'current'));
			await store.insertKey(keyOf('new', 'next'));
			const answers = await Promise.all([
				store.promote('new', at(1_000), at(HOUR)),
				store.promote('new', at(1_000), at(HOUR)),
				store.promote('new', at(1_000), at(HOUR)),
			]);
			equal(
				answers.filter(Boolean).length,
				1,
				'exactly one of three concurrent promotes wins',
			);
			equal(
				await store.promote('new', at(5_000), at(2 * HOUR)),
				false,
				'a current key is not promoted',
			);
			equal(
				await store.promote('old', at(5_000), at(2 * HOUR)),
				false,
				'a retired key is not promoted',
			);
			const keys = await store.findKeys(at(6_000));
			equal(
				keys.find((key) => key.kid === 'old')?.publishUntil,
				at(HOUR),
				'the later calls changed nothing',
			);
		},
	},
	{
		id: 'keys.retire',
		group,
		name: 'retires a key once, keeping its first retiredAt',
		async run({ store }) {
			await store.insertKey(keyOf('k1', 'current'));
			equal(await store.retire('k1', at(1_000), at(HOUR)), true, 'retire');
			equal(
				await store.retire('k1', at(2_000), at(2 * HOUR)),
				false,
				'a retired key is not retired again',
			);
			const [found] = await store.findKeys(at(3_000));
			equal(found?.status, 'retired', 'status');
			equal(found?.retiredAt, at(1_000), 'retiredAt is the first');
			equal(found?.publishUntil, at(HOUR), 'publishUntil is the first');
		},
	},
	{
		id: 'keys.retiredPublished',
		group,
		name: 'answers a retired key until its publishUntil, and not at or after it; current and next keys always',
		async run({ store }) {
			await store.insertKey(keyOf('gone', 'current'));
			await store.retire('gone', at(1_000), at(HOUR));
			await store.insertKey(keyOf('cur', 'current'));
			await store.insertKey(keyOf('nxt', 'next'));
			const before = await store.findKeys(at(HOUR - 1));
			equal(
				before.map((key) => key.kid).sort(),
				['cur', 'gone', 'nxt'],
				'a retired key is answered before publishUntil',
			);
			const after = await store.findKeys(at(HOUR));
			equal(
				after.map((key) => key.kid).sort(),
				['cur', 'nxt'],
				'a retired key is not answered at publishUntil',
			);
		},
	},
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
		name: 'retires every current key on promote, each published until publishUntil',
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
];
