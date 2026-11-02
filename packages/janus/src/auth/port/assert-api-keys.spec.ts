import { describe, expect, it } from 'bun:test';
import { assertApiKeyStore } from './assert-api-keys';
import { createMemoryApiKeys } from './memory';

describe('assertApiKeyStore', () => {
	it('accepts a complete store and reports the optional capability', () => {
		expect(assertApiKeyStore(createMemoryApiKeys(), 'janus')).toEqual({
			collectExpired: true,
		});
	});

	it('reports a store without deleteExpiredApiKeys as not collecting, not as broken', () => {
		const { deleteExpiredApiKeys: _, ...store } = createMemoryApiKeys();

		expect(assertApiKeyStore(store, 'janus')).toEqual({
			collectExpired: false,
		});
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
	});
});
