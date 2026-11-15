import { describe, expect, it } from 'bun:test';
import { fixedClock } from '@softistx/janus';
import { createMemoryDPoPReplayCache, replayKey } from './replay';

describe('replayKey', () => {
	it('is a fixed-size base64url hash of the key and the jti', () => {
		const key = replayKey('thumb', 'j'.repeat(256));
		expect(key).toMatch(/^[A-Za-z0-9_-]{43}$/);
		expect(replayKey('thumb', 'a')).toBe(replayKey('thumb', 'a'));
		expect(replayKey('thumb', 'a')).not.toBe(replayKey('thumb', 'b'));
		expect(replayKey('other', 'a')).not.toBe(replayKey('thumb', 'a'));
	});
});

describe('the memory replay cache', () => {
	it('spends once and expires keys', async () => {
		const clock = fixedClock(1_000_000);
		const cache = createMemoryDPoPReplayCache(clock);
		const expires = () => new Date(clock.now().getTime() + 60_000);
		expect(await cache.spend('k', expires())).toBe(true);
		expect(await cache.spend('k', expires())).toBe(false);
		clock.advance(60_000);
		expect(await cache.spend('k', expires())).toBe(true);
	});

	it('sweeps lapsed keys without losing live ones', async () => {
		const clock = fixedClock(0);
		const cache = createMemoryDPoPReplayCache(clock);
		await cache.spend('live', new Date(10_000_000));
		for (let i = 0; i < 300; i++) await cache.spend(`k${i}`, new Date(1_000));
		clock.advance(5_000);
		for (let i = 0; i < 300; i++) await cache.spend('x', new Date(10_000_000));
		expect(await cache.spend('live', new Date(10_000_000))).toBe(false);
		expect(await cache.spend('k1', new Date(10_000_000))).toBe(true);
	});

	it('defaults to the system clock', async () => {
		const cache = createMemoryDPoPReplayCache();
		const expires = new Date(Date.now() + 60_000);
		expect(await cache.spend('k', expires)).toBe(true);
		expect(await cache.spend('k', expires)).toBe(false);
	});
});
