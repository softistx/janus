import { describe, expect, it } from 'bun:test';
import { hasher, person } from '../../../test/auth';
import { janus } from '../janus';
import { createMemoryApiKeys, createMemoryStores } from '../port/memory';

const wire = (apiKeys: Record<string, unknown>) => () =>
	janus({
		user: person,
		password: { login: 'email' },
		store: createMemoryStores(),
		hasher,
		apiKeys: apiKeys as never,
	});

const valid = {
	store: createMemoryApiKeys(),
	prefix: 'sl_',
	lifetimes: ['30d'],
};

describe('janus({ apiKeys }): wiring', () => {
	it('accepts the smallest block', () => {
		expect(wire(valid)).not.toThrow();
	});

	it.each([
		['prefix', { prefix: 'SL_' }, 'janus: apiKeys.prefix'],
		['prefix', { prefix: 'sl' }, 'janus: apiKeys.prefix'],
		['prefix', { prefix: '_' }, 'janus: apiKeys.prefix'],
		['prefix', { prefix: `${'a'.repeat(17)}_` }, 'janus: apiKeys.prefix'],
		['prefix', { prefix: 3 }, 'janus: apiKeys.prefix'],
		['lifetimes', { lifetimes: [] }, 'janus: apiKeys.lifetimes'],
		['lifetimes', { lifetimes: undefined }, 'janus: apiKeys.lifetimes'],
		['lifetimes', { lifetimes: ['23h'] }, 'janus: apiKeys.lifetimes'],
		['lifetimes', { lifetimes: ['forever'] }, 'janus: apiKeys.lifetimes'],
		['maxActive', { maxActive: 0 }, 'janus: apiKeys.maxActive'],
		['maxActive', { maxActive: 101 }, 'janus: apiKeys.maxActive'],
		['maxActive', { maxActive: 1.5 }, 'janus: apiKeys.maxActive'],
		['freshWithin', { freshWithin: 'soon' }, 'janus: apiKeys.freshWithin'],
		['lastUsedEvery', { lastUsedEvery: 'x' }, 'janus: apiKeys.lastUsedEvery'],
		['types', { types: ['ghost'] }, 'janus: apiKeys.types'],
		['types', { types: [] }, 'janus: apiKeys.types'],
		[
			'revokeOnPasswordReset',
			{ revokeOnPasswordReset: 'no' },
			'janus: apiKeys.revokeOnPasswordReset',
		],
	])(
		'refuses a bad %s with a TypeError naming it',
		(_name, change, message) => {
			expect(wire({ ...valid, ...change })).toThrow(TypeError);
			expect(wire({ ...valid, ...change })).toThrow(message);
		},
	);

	it('accepts the bounds: 1d, maxActive 1 and 100', () => {
		expect(wire({ ...valid, lifetimes: ['1d'], maxActive: 1 })).not.toThrow();
		expect(wire({ ...valid, maxActive: 100 })).not.toThrow();
	});

	it.each([
		['0', 0],
		['a text that is no duration', 'a week'],
		['a negative number', -1],
	])('refuses a service.maxGrace of %s, naming it', (_name, maxGrace) => {
		const service = { authorize: () => true, maxGrace };
		expect(wire({ ...valid, service })).toThrow(TypeError);
		expect(wire({ ...valid, service })).toThrow('apiKeys.service.maxGrace');
	});

	it('accepts a service.maxGrace as a duration', () => {
		const service = { authorize: () => true, maxGrace: '1h' };
		expect(wire({ ...valid, service })).not.toThrow();
	});

	it('refuses a store missing a method, naming apiKeys.store', () => {
		const { insertApiKey: _gone, ...broken } = createMemoryApiKeys();
		expect(wire({ ...valid, store: broken })).toThrow('janus: apiKeys.store');
		expect(wire({ ...valid, store: null })).toThrow('janus: apiKeys.store');
	});

	it('refuses a block that is not an object', () => {
		expect(wire(null as never)).toThrow('janus: apiKeys');
	});

	it('refuses a user type named apiKeys: janus() answers that name', () => {
		expect(() =>
			janus({
				users: { apiKeys: { schema: person } },
				store: createMemoryStores(),
			} as never),
		).toThrow('apiKeys');
	});
});

describe('auth.apiKeys, as a type', () => {
	it('is absent without the block, and present with it', () => {
		const without = janus({
			user: person,
			password: { login: 'email' },
			store: createMemoryStores(),
			hasher,
		});
		// @ts-expect-error — no `apiKeys` block, no `auth.apiKeys`
		expect(without.apiKeys).toBeUndefined();

		const withKeys = janus({
			user: person,
			password: { login: 'email' },
			store: createMemoryStores(),
			hasher,
			apiKeys: { ...valid, lifetimes: ['30d', '90d'] },
		});
		expect(typeof withKeys.apiKeys.create).toBe('function');
	});

	it('takes only a lifetime the block lists', () => {
		const auth = janus({
			user: person,
			password: { login: 'email' },
			store: createMemoryStores(),
			hasher,
			apiKeys: { ...valid, lifetimes: ['30d', '90d'] },
		});
		const call = (): unknown =>
			// @ts-expect-error — '7d' is not a configured lifetime
			auth.apiKeys.create({} as never, { name: 'a', lifetime: '7d' });
		expect(call).toBeFunction();
	});
});
