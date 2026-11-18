import { describe, expect, test } from 'bun:test';
import { fixedClock } from '@softistx/janus';
import {
	createIssuerCache,
	FAILURE_COOLDOWN_MS,
	ISSUER_TTL_MS,
} from './issuer-cache';

function counted(clock = fixedClock(1_000_000), options = {}) {
	const cache = createIssuerCache<string>(clock, options);
	const loads: string[] = [];
	const get = (issuer: string, fail?: Error) =>
		cache.get(issuer, async () => {
			loads.push(issuer);
			if (fail !== undefined) throw fail;
			return `${issuer}#${loads.length}`;
		});
	return { clock, get, loads };
}

describe('createIssuerCache', () => {
	test('concurrent lookups of one issuer share one load', async () => {
		const { get, loads } = counted();
		const [one, two] = await Promise.all([get('a'), get('a')]);
		expect(one).toBe(two);
		expect(loads).toEqual(['a']);
	});

	test('keeps a value for an hour, then loads again', async () => {
		const { clock, get, loads } = counted(fixedClock(1_000_000), {
			idleMs: 10 * ISSUER_TTL_MS,
		});
		await get('a');
		clock.advance(ISSUER_TTL_MS - 1);
		await get('a');
		expect(loads).toEqual(['a']);
		clock.advance(1);
		await get('a');
		expect(loads).toEqual(['a', 'a']);
	});

	test('a failure is not kept: after the 30 s cooldown the next lookup loads again', async () => {
		const { clock, get, loads } = counted();
		const down = new Error('down');
		await expect(get('a', down)).rejects.toBe(down);
		clock.advance(FAILURE_COOLDOWN_MS - 1);
		await expect(get('a')).rejects.toBe(down);
		expect(loads).toEqual(['a']);
		clock.advance(1);
		expect(await get('a')).toBe('a#2');
		expect(loads).toEqual(['a', 'a']);
	});

	test('concurrent callers of a failing load share the one failure', async () => {
		const { get, loads } = counted();
		const down = new Error('down');
		const results = await Promise.allSettled([get('a', down), get('a', down)]);
		expect(results.map((result) => result.status)).toEqual([
			'rejected',
			'rejected',
		]);
		expect(loads).toEqual(['a']);
	});

	test('past max, the least recently used issuer goes first', async () => {
		const { get, loads } = counted(fixedClock(1_000_000), { max: 2 });
		await get('a');
		await get('b');
		await get('a'); // a is now the most recent
		await get('c'); // evicts b
		await get('a');
		expect(loads).toEqual(['a', 'b', 'c']);
		await get('b');
		expect(loads).toEqual(['a', 'b', 'c', 'b']);
	});

	test('an issuer unused for idleMs is dropped', async () => {
		const { clock, get, loads } = counted(fixedClock(1_000_000), {
			idleMs: 5_000,
		});
		await get('a');
		clock.advance(4_999);
		await get('a'); // used again: idle clock restarts
		clock.advance(4_999);
		await get('a');
		expect(loads).toEqual(['a']);
		clock.advance(5_000);
		await get('a');
		expect(loads).toEqual(['a', 'a']);
	});

	test('a cooldown entry is evicted like any other past max', async () => {
		const { get, loads } = counted(fixedClock(1_000_000), { max: 1 });
		const down = new Error('down');
		await expect(get('a', down)).rejects.toBe(down);
		await get('b'); // evicts a, failure included
		expect(await get('a')).toBe('a#3');
		expect(loads).toEqual(['a', 'b', 'a']);
	});

	test('a refresh that fails does not fall back to the stale value', async () => {
		const { clock, get, loads } = counted(fixedClock(1_000_000), {
			idleMs: 10 * ISSUER_TTL_MS,
		});
		await get('a');
		clock.advance(ISSUER_TTL_MS);
		const down = new Error('down');
		await expect(get('a', down)).rejects.toBe(down);
		await expect(get('a')).rejects.toBe(down); // cooldown, still no stale value
		expect(loads).toEqual(['a', 'a']);
	});

	test('a pending lookup is shared, and not any more once pendingMs has passed', async () => {
		const clock = fixedClock(1_000_000);
		const cache = createIssuerCache<string>(clock, { pendingMs: 15_000 });
		let calls = 0;
		const hang = () => {
			calls += 1;
			return new Promise<string>(() => undefined);
		};
		void cache.get('a', hang);
		clock.advance(14_999);
		void cache.get('a', hang);
		await Promise.resolve();
		expect(calls).toBe(1);
		clock.advance(1);
		expect(await cache.get('a', async () => 'fresh')).toBe('fresh');
		expect(calls).toBe(1);
	});

	test('idle time counts from the last use, also for a lookup that is pending', async () => {
		const clock = fixedClock(1_000_000);
		const cache = createIssuerCache<string>(clock, { idleMs: 1_000 });
		void cache.get('a', () => new Promise<string>(() => undefined));
		clock.advance(1_000);
		expect(await cache.get('a', async () => 'fresh')).toBe('fresh');
	});
});
