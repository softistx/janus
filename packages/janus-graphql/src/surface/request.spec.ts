import { describe, expect, it } from 'bun:test';
import { requestOf } from './request';

describe('requestOf', () => {
	it('answers the context request', () => {
		const request = new Request('http://localhost/');
		expect(requestOf({ request }, 'socialResolvers')).toBe(request);
	});

	it('names the caller in the wiring error', () => {
		for (const ctx of [undefined, {}]) {
			expect(() => requestOf(ctx, 'passkeyResolvers')).toThrow(
				new TypeError(
					'passkeyResolvers(): the GraphQL context has no request — build the context from an HTTP request (Yoga does)',
				),
			);
		}
	});
});
