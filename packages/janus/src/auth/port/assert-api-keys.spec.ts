import { describe, expect, it } from 'bun:test';
import { assertApiKeyStore } from './assert-api-keys';
import { createMemoryApiKeys } from './memory';

describe('assertApiKeyStore', () => {
	it('accepts a complete store and reports the optional capabilities', () => {
		expect(assertApiKeyStore(createMemoryApiKeys(), 'janus')).toEqual({
			collectExpired: true,
			bound: true,
			expiryNotice: true,
		});
	});

	it('reports a store without deleteExpiredApiKeys as not collecting, not as broken', () => {
		const { deleteExpiredApiKeys: _, ...store } = createMemoryApiKeys();

		expect(assertApiKeyStore(store, 'janus')).toMatchObject({
			collectExpired: false,
		});
	});

	it('reports a store with only the required methods as having no bound or expiry capability', () => {
		const {
			deleteExpiredApiKeys: _d,
			listBoundApiKeys: _l,
			revokeBoundApiKeys: _r,
			listExpiringApiKeys: _e,
			markApiKeyExpiryNotified: _m,
			...store
		} = createMemoryApiKeys();

		expect(assertApiKeyStore(store, 'janus')).toEqual({
			collectExpired: false,
			bound: false,
			expiryNotice: false,
		});
	});

	it('refuses half a capability, naming the method missing', () => {
		const { revokeBoundApiKeys: _, ...bound } = createMemoryApiKeys();
		expect(() => assertApiKeyStore(bound, 'janus')).toThrow(
			'janus: the API key store has listBoundApiKeys without revokeBoundApiKeys: the bound capability needs both',
		);

		const { listExpiringApiKeys: _e, ...expiry } = createMemoryApiKeys();
		expect(() => assertApiKeyStore(expiry, 'janus')).toThrow(
			'has markApiKeyExpiryNotified without listExpiringApiKeys',
		);
	});

	it('names the missing method and the call to fix', () => {
		const { touchApiKey: _, ...store } = createMemoryApiKeys();

		expect(() => assertApiKeyStore(store, 'janus')).toThrow(
			'janus: the API key store has no method touchApiKey, which the port requires',
		);
	});

	it('refuses a store that is not an object', () => {
		for (const bad of [undefined, null, 'store', 3]) {
			expect(() => assertApiKeyStore(bad, 'janus')).toThrow(TypeError);
		}
	});

	it('refuses an optional method that is not a function', () => {
		expect(() =>
			assertApiKeyStore(
				{ ...createMemoryApiKeys(), deleteExpiredApiKeys: 'yes' },
				'janus',
			),
		).toThrow('deleteExpiredApiKeys must be a function or absent');
		expect(() =>
			assertApiKeyStore(
				{ ...createMemoryApiKeys(), listBoundApiKeys: 'yes' },
				'janus',
			),
		).toThrow('listBoundApiKeys must be a function or absent');
	});
});
