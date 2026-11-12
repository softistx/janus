import { describe, expect, it } from 'bun:test';
import { z } from 'zod';
import { fixedClock } from '../../time/clock';
import { scryptHasher } from '../hashers';
import { janus } from '../janus';
import { createMemoryStores } from '../port/memory';
import { createJanusIssuers } from './create';

const hosts: Record<string, { issuer: string; version: string }> = {
	'a.test': { issuer: 'a', version: '1' },
	'b.test': { issuer: 'b', version: '1' },
	'c.test': { issuer: 'c', version: '1' },
};
const at = (host: string) => new Request(`https://${host}/`);

function wire(cache?: { max?: number; idle?: '10m' }) {
	const built: string[] = [];
	const clock = fixedClock(new Date('2026-01-01T00:00:00Z'));
	const issuers = createJanusIssuers({
		resolve: (request) => hosts[new URL(request.url).host] ?? null,
		build: (tenant) => {
			built.push(`${tenant.issuer}@${tenant.version}`);
			return janus({
				user: z.object({ email: z.email() }),
				password: { login: 'email' },
				store: createMemoryStores(),
				hasher: scryptHasher(),
			});
		},
		...(cache === undefined ? {} : { cache }),
		clock,
	});
	return { issuers, built, clock };
}

describe('createJanusIssuers', () => {
	it('gives two issuers two instances, each with its own store', async () => {
		const { issuers } = wire();
		const a = await issuers.forRequest(at('a.test'));
		const b = await issuers.forRequest(at('b.test'));
		expect(a).not.toBeNull();
		expect(b).not.toBe(a);
	});

	it('reuses the instance for one issuer and one version', async () => {
		const { issuers, built } = wire();
		const first = await issuers.forRequest(at('a.test'));
		expect(await issuers.forRequest(at('a.test'))).toBe(first);
		expect(built).toEqual(['a@1']);
	});

	it('rebuilds when the version changes, and only then', async () => {
		const { issuers, built } = wire();
		const before = await issuers.forRequest(at('a.test'));
		hosts['a.test'] = { issuer: 'a', version: '2' };
		try {
			const after = await issuers.forRequest(at('a.test'));
			expect(after).not.toBe(before);
			expect(await issuers.forRequest(at('a.test'))).toBe(after);
			expect(built).toEqual(['a@1', 'a@2']);
		} finally {
			hosts['a.test'] = { issuer: 'a', version: '1' };
		}
	});

	it('answers null for an unknown issuer, and builds nothing', async () => {
		const { issuers, built } = wire();
		expect(await issuers.forRequest(at('nobody.test'))).toBeNull();
		expect(built).toEqual([]);
	});

	it('evicts the least recently used past cache.max', async () => {
		const { issuers, built } = wire({ max: 2 });
		await issuers.forRequest(at('a.test'));
		await issuers.forRequest(at('b.test'));
		await issuers.forRequest(at('a.test')); // a is the most recent
		await issuers.forRequest(at('c.test')); // b goes
		await issuers.forRequest(at('a.test'));
		expect(built).toEqual(['a@1', 'b@1', 'c@1']);
		await issuers.forRequest(at('b.test'));
		expect(built).toHaveLength(4);
	});

	it('drops an instance idle for cache.idle, on the injected clock', async () => {
		const { issuers, built, clock } = wire({ idle: '10m' });
		await issuers.forRequest(at('a.test'));
		clock.advance(9 * 60_000);
		await issuers.forRequest(at('a.test'));
		clock.advance(9 * 60_000);
		await issuers.forRequest(at('a.test'));
		expect(built).toHaveLength(1);
		clock.advance(10 * 60_000);
		await issuers.forRequest(at('a.test'));
		expect(built).toHaveLength(2);
	});

	it('builds once for concurrent first requests', async () => {
		const { issuers, built } = wire();
		const all = await Promise.all([
			issuers.forRequest(at('a.test')),
			issuers.forRequest(at('a.test')),
			issuers.forRequest(at('a.test')),
		]);
		expect(all[1]).toBe(all[0]);
		expect(all[2]).toBe(all[0]);
		expect(built).toEqual(['a@1']);
	});

	it('evict drops one issuer and nothing else', async () => {
		const { issuers, built } = wire();
		await issuers.forRequest(at('a.test'));
		await issuers.forRequest(at('b.test'));
		issuers.evict('a');
		issuers.evict('unknown');
		await issuers.forRequest(at('a.test'));
		await issuers.forRequest(at('b.test'));
		expect(built).toEqual(['a@1', 'b@1', 'a@1']);
	});

	it('does not keep a failed build, nor read a failed resolve as null', async () => {
		let fail = true;
		const issuers = createJanusIssuers({
			resolve: (request) =>
				request.headers.has('x-down')
					? Promise.reject(new Error('directory down'))
					: { issuer: 'a', version: '1' },
			build: () => {
				if (fail) throw new Error('boom');
				return { ok: true };
			},
		});
		await expect(issuers.forRequest(at('a.test'))).rejects.toThrow('boom');
		fail = false;
		expect(await issuers.forRequest(at('a.test'))).toEqual({ ok: true });
		const down = new Request('https://a.test/', { headers: { 'x-down': '1' } });
		await expect(issuers.forRequest(down)).rejects.toThrow('directory down');
	});

	it('a build that fails late does not drop the newer entry', async () => {
		let version = '1';
		const fails: Array<(error: Error) => void> = [];
		let calls = 0;
		const issuers = createJanusIssuers({
			resolve: () => ({ issuer: 'a', version }),
			build: () => {
				calls += 1;
				if (calls > 1) return Promise.resolve({ n: calls });
				return new Promise<{ n: number }>((_, reject) => {
					fails.push(reject);
				});
			},
		});
		const slow = issuers.forRequest(at('a.test'));
		const settled = slow.catch((error: unknown) => error);
		version = '2';
		const newer = await issuers.forRequest(at('a.test'));
		fails[0]?.(new Error('late'));
		expect(await settled).toBeInstanceOf(Error);
		expect(await issuers.forRequest(at('a.test'))).toBe(newer);
		expect(calls).toBe(2);
	});

	it('an older version arriving after a newer one replaces it', async () => {
		let version = '2';
		let calls = 0;
		const issuers = createJanusIssuers({
			resolve: () => ({ issuer: 'a', version }),
			build: () => ({ n: ++calls }),
		});
		await issuers.forRequest(at('a.test'));
		version = '1';
		expect(await issuers.forRequest(at('a.test'))).toEqual({ n: 2 });
		version = '2';
		expect(await issuers.forRequest(at('a.test'))).toEqual({ n: 3 });
	});

	it('refuses wrong options and a malformed key', async () => {
		const ok = { resolve: () => null, build: () => 1 };
		// @ts-expect-error resolve is required
		expect(() => createJanusIssuers({ build: () => 1 })).toThrow(TypeError);
		// @ts-expect-error build is required
		expect(() => createJanusIssuers({ resolve: () => null })).toThrow(
			TypeError,
		);
		expect(() => createJanusIssuers({ ...ok, cache: { max: 0 } })).toThrow(
			TypeError,
		);
		const bad = createJanusIssuers({
			// @ts-expect-error version must be a string
			resolve: () => ({ issuer: 'a', version: 1 }),
			build: () => 1,
		});
		await expect(bad.forRequest(at('a.test'))).rejects.toThrow(TypeError);
	});
});
