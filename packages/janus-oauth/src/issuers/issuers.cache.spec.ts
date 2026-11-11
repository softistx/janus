import { describe, expect, it } from 'bun:test';
import { refused } from '../../test/flow';
import { createMemoryOAuthStore } from '../store/memory';
import { at, hosts, tenantOf, wire } from './issuers.fixtures';

describe('createOAuthIssuers: cache', () => {
	it('builds an issuer once and serves it from the cache after', async () => {
		const env = wire();
		const first = await env.issuers.serverFor(at(hosts.a));
		const second = await env.issuers.serverFor(at(hosts.a));
		expect(second).toBe(first);
		expect(env.built).toEqual(['https://a.example.test@1']);
		expect(env.resolved).toEqual([hosts.a, hosts.a]);
	});

	it('shares one build between concurrent misses for one issuer', async () => {
		const env = wire();
		const servers = await Promise.all([
			env.issuers.serverFor(at(hosts.a)),
			env.issuers.serverFor(at(hosts.a)),
			env.issuers.handle(
				at(hosts.a, '/.well-known/oauth-authorization-server'),
			),
		]);
		expect(servers[0]).toBe(servers[1]);
		expect(env.built).toHaveLength(1);
	});

	it('rebuilds when the resolved version changes, and only then', async () => {
		const env = wire();
		const before = await env.issuers.serverFor(at(hosts.a));
		env.tenants.set(hosts.a, tenantOf('a', '2'));
		const after = await env.issuers.serverFor(at(hosts.a));
		expect(after).not.toBe(before);
		expect(await env.issuers.serverFor(at(hosts.a))).toBe(after);
		expect(env.built).toEqual([
			'https://a.example.test@1',
			'https://a.example.test@2',
		]);
	});

	it('evicts the least recently used past max', async () => {
		const env = wire({ cache: { max: 2 } });
		env.tenants.set('c.example.test', {
			host: 'c.example.test',
			issuer: 'https://c.example.test',
			version: '1',
		});
		await env.issuers.serverFor(at(hosts.a));
		await env.issuers.serverFor(at(hosts.b));
		await env.issuers.serverFor(at(hosts.a)); // a is now the most recent
		await env.issuers.serverFor(at('c.example.test')); // b goes
		await env.issuers.serverFor(at(hosts.a));
		expect(env.built).toEqual([
			'https://a.example.test@1',
			'https://b.example.test@1',
			'https://c.example.test@1',
		]);
		await env.issuers.serverFor(at(hosts.b));
		expect(env.built).toHaveLength(4);
	});

	it('drops a server idle for the idle time, on the injected clock', async () => {
		const env = wire({ cache: { idle: '10m' } });
		await env.issuers.serverFor(at(hosts.a));
		env.clock.advance(9 * 60_000);
		await env.issuers.serverFor(at(hosts.a)); // used: the idle time restarts
		env.clock.advance(9 * 60_000);
		await env.issuers.serverFor(at(hosts.a));
		expect(env.built).toHaveLength(1);
		env.clock.advance(10 * 60_000);
		await env.issuers.serverFor(at(hosts.a));
		expect(env.built).toHaveLength(2);
	});

	it('evict drops one issuer and nothing else', async () => {
		const env = wire();
		await env.issuers.serverFor(at(hosts.a));
		await env.issuers.serverFor(at(hosts.b));
		env.issuers.evict('https://a.example.test');
		env.issuers.evict('https://unknown.example.test');
		await env.issuers.serverFor(at(hosts.a));
		await env.issuers.serverFor(at(hosts.b));
		expect(env.built).toEqual([
			'https://a.example.test@1',
			'https://b.example.test@1',
			'https://a.example.test@1',
		]);
	});
});

describe('createOAuthIssuers: failures reject, never null', () => {
	it('rejects when resolve fails', async () => {
		const env = wire({
			resolve: () => {
				throw new Error('directory down');
			},
		});
		expect(await refused(env.issuers.serverFor(at(hosts.a)))).toMatchObject({
			message: 'directory down',
		});
		expect(await refused(env.issuers.handle(at(hosts.a)))).toMatchObject({
			message: 'directory down',
		});
	});

	it('rejects a malformed resolve answer with a TypeError', async () => {
		const env = wire({
			resolve: () => ({ issuer: 'https://a.example.test' }) as never,
		});
		expect(await refused(env.issuers.serverFor(at(hosts.a)))).toBeInstanceOf(
			TypeError,
		);
	});

	it('rejects when build fails, shares the failure, and builds again next time', async () => {
		let fail = true;
		const env = wire();
		const failing = wire({
			build: async (tenant) => {
				await Promise.resolve();
				if (fail) throw new Error('store down');
				return env.build(tenant);
			},
		});
		const both = await Promise.allSettled([
			failing.issuers.serverFor(at(hosts.a)),
			failing.issuers.serverFor(at(hosts.a)),
		]);
		expect(both.map((r) => r.status)).toEqual(['rejected', 'rejected']);
		fail = false;
		expect((await failing.issuers.serverFor(at(hosts.a)))?.issuer).toBe(
			'https://a.example.test',
		);
	});

	it('rejects options whose issuer is not the resolved one', async () => {
		const env = wire();
		const wrong = wire({
			build: async (tenant) => ({
				...(await env.build(tenant)),
				issuer: 'https://b.example.test',
			}),
		});
		expect(await refused(wrong.issuers.serverFor(at(hosts.a)))).toMatchObject({
			message: expect.stringContaining('resolved issuer'),
		});
	});

	it('has no handle without endpoints, and serverFor still works', async () => {
		const env = wire({ endpoints: undefined as never });
		expect(await env.issuers.serverFor(at(hosts.a))).not.toBeNull();
		expect('handle' in env.issuers).toBe(false);
	});

	it('refuses a store that already serves another issuer', async () => {
		const shared = wire();
		const store = createMemoryOAuthStore();
		const reusing = wire({
			build: async (tenant) => ({
				...(await shared.build(tenant)),
				store,
			}),
		});
		expect(await reusing.issuers.serverFor(at(hosts.a))).not.toBeNull();
		expect(await refused(reusing.issuers.serverFor(at(hosts.b)))).toMatchObject(
			{
				message: expect.stringContaining('store of its own'),
			},
		);
		// the same issuer rebuilt at a new version may keep its store
		reusing.tenants.set(hosts.a, tenantOf('a', '2'));
		expect(await reusing.issuers.serverFor(at(hosts.a))).not.toBeNull();
	});

	it('a build that fails late does not drop the newer entry', async () => {
		let release: (() => void) | undefined;
		const gate = new Promise<void>((resolve) => {
			release = resolve;
		});
		const env = wire();
		const slow = wire({
			build: async (tenant) => {
				if (tenant.version === '1') {
					await gate;
					throw new Error('late failure');
				}
				return env.build(tenant);
			},
		});
		const first = slow.issuers.serverFor(at(hosts.a));
		const settled = first.then(
			() => 'resolved',
			() => 'rejected',
		);
		slow.issuers.evict('https://a.example.test');
		slow.tenants.set(hosts.a, tenantOf('a', '2'));
		const second = await slow.issuers.serverFor(at(hosts.a));
		release?.();
		expect(await settled).toBe('rejected');
		// v2 is still cached: asking again builds nothing more
		expect(await slow.issuers.serverFor(at(hosts.a))).toBe(second);
	});

	it('an older version arriving after a newer one replaces it', async () => {
		const env = wire();
		env.tenants.set(hosts.a, tenantOf('a', '2'));
		await env.issuers.serverFor(at(hosts.a));
		env.tenants.set(hosts.a, tenantOf('a', '1'));
		await env.issuers.serverFor(at(hosts.a));
		env.tenants.set(hosts.a, tenantOf('a', '2'));
		await env.issuers.serverFor(at(hosts.a));
		expect(env.built).toEqual([
			'https://a.example.test@2',
			'https://a.example.test@1',
			'https://a.example.test@2',
		]);
	});

	it('refuses wrong options at wiring time', () => {
		expect(() => wire({ cache: { max: 0 } })).toThrow('cache.max');
		for (const endpoints of [{}, { consentUrl: '' }]) {
			expect(() => wire({ endpoints: endpoints as never })).toThrow(
				'endpoints.consentUrl must be a path or an absolute URL',
			);
		}
		expect(() => wire({ cache: { idle: 'soon' as never } })).toThrow();
		expect(() => wire({ build: 1 as never })).toThrow(
			'build must be a function',
		);
	});
});
