import { describe, expect, it } from 'bun:test';
import { assertApiKeyStore } from './assert-api-keys';
import { createMemoryApiKeys } from './memory';

describe('assertApiKeyStore', () => {
	it('accepts a complete store and reports the optional capabilities', () => {
		expect(assertApiKeyStore(createMemoryApiKeys(), 'janus')).toEqual({
			collectExpired: true,
			bound: true,
			userBound: true,
			expiryNotice: true,
			update: true,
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
			listUserBoundApiKeys: _u,
			listExpiringApiKeys: _e,
			markApiKeyExpiryNotified: _m,
			updateApiKey: _up,
			...store
		} = createMemoryApiKeys();

		expect(assertApiKeyStore(store, 'janus')).toEqual({
			collectExpired: false,
			bound: false,
			userBound: false,
			expiryNotice: false,
			update: false,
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

	it('reports a store with bound but without listUserBoundApiKeys as lacking userBound', () => {
		const { listUserBoundApiKeys: _, ...store } = createMemoryApiKeys();

		expect(assertApiKeyStore(store, 'janus')).toMatchObject({
			bound: true,
			userBound: false,
		});
	});

	it('refuses listUserBoundApiKeys without the bound capability', () => {
		const {
			listBoundApiKeys: _l,
			revokeBoundApiKeys: _r,
			...store
		} = createMemoryApiKeys();

		expect(() => assertApiKeyStore(store, 'janus')).toThrow(
			'janus: the API key store has listUserBoundApiKeys without the bound capability',
		);
		expect(() =>
			assertApiKeyStore(
				{ ...createMemoryApiKeys(), listUserBoundApiKeys: 'yes' },
				'janus',
			),
		).toThrow('listUserBoundApiKeys must be a function or absent');
	});

	it('refuses updateApiKey without the bound capability', () => {
		const {
			listBoundApiKeys: _l,
			revokeBoundApiKeys: _r,
			listUserBoundApiKeys: _u,
			...store
		} = createMemoryApiKeys();

		expect(() => assertApiKeyStore(store, 'janus')).toThrow(TypeError);
		expect(() => assertApiKeyStore(store, 'janus')).toThrow(
			'janus: the API key store has updateApiKey without the bound capability',
		);
		expect(() =>
			assertApiKeyStore(
				{ ...createMemoryApiKeys(), updateApiKey: 'yes' },
				'janus',
			),
		).toThrow('updateApiKey must be a function or absent');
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
