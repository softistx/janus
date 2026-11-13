import { describe, expect, it } from 'bun:test';
import { apiKeysResolvers } from './index';
import type { ApiKeysAuth, ApiKeysResolversOptions } from './types';

const auth = {
	apiKeys: {
		create: async () => {
			throw new Error('unused');
		},
		list: async () => ({ items: [], nextCursor: null }),
		listBound: async () => ({ items: [], nextCursor: null }),
		revoke: async () => {},
	},
} as unknown as ApiKeysAuth;

const allow = { create: () => true, list: () => true, revoke: () => true };
const lifetimes = { days: [30, 90, 365], default: 90 } as const;

const wire = (options: Partial<ApiKeysResolversOptions>) => () =>
	apiKeysResolvers({ auth, lifetimes, authorize: allow, ...options } as never);

describe('apiKeysResolvers wiring', () => {
	it('answers the resolver map of the SDL', () => {
		const map = wire({})();
		expect(Object.keys(map.Query)).toEqual([
			'apiKeys',
			'boundApiKeys',
			'apiKeyLifetimes',
		]);
		expect(Object.keys(map.Mutation)).toEqual(['createApiKey', 'revokeApiKey']);
	});

	it('refuses an auth without apiKeys', () => {
		expect(wire({ auth: {} as never })).toThrow(
			new TypeError(
				'apiKeysResolvers(): auth has no apiKeys — give janus() `apiKeys`',
			),
		);
	});

	it('refuses an authorize without each of its three hooks', () => {
		for (const missing of ['create', 'list', 'revoke']) {
			const { [missing as 'create']: _, ...rest } = allow;
			expect(wire({ authorize: rest as never })).toThrow(/`authorize` needs/);
		}
		expect(wire({ authorize: undefined as never })).toThrow(
			/`authorize` needs/,
		);
	});

	it('refuses lifetimes that list none, a non-positive or fractional day, or a default outside them', () => {
		expect(wire({ lifetimes: undefined as never })).toThrow(
			/at least one lifetime/,
		);
		expect(wire({ lifetimes: { days: [] as never, default: 90 } })).toThrow(
			/at least one lifetime/,
		);
		expect(wire({ lifetimes: { days: [0], default: 0 } })).toThrow(
			/positive whole numbers/,
		);
		expect(wire({ lifetimes: { days: [1.5], default: 1.5 } })).toThrow(
			/positive whole numbers/,
		);
		expect(wire({ lifetimes: { days: [30], default: 90 } })).toThrow(
			/default must be one of/,
		);
	});

	it('refuses a bound that is not a function', () => {
		expect(wire({ bound: 'workspace' as never })).toThrow(
			/`bound` must be a function/,
		);
	});
});
