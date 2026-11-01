import { describe, expect, it } from 'bun:test';
import { rejection } from '../../../test/rejection';
import { type JanusError, StoreFailure } from '../../errors/janus-error';
import { createMemoryApiKeys } from '../port/memory';
import type { ApiKeyStore } from '../port/types';
import { setup, withKey } from './api-keys.fixtures';

describe('authenticate: store outage', () => {
	for (const method of ['findApiKey', 'touchApiKey'] as const) {
		it(`rejects with STORE_FAILED when ${method} fails, never anonymous`, async () => {
			const real = createMemoryApiKeys();
			let down = false;
			const keys: ApiKeyStore = {
				...real,
				[method]: async (...args: unknown[]) => {
					if (down) throw new Error('connect ECONNREFUSED');
					return (real[method] as (...a: unknown[]) => Promise<unknown>)(
						...args,
					);
				},
			};
			const context = setup({ keys });
			const { request } = await withKey(context);

			down = true;
			const error = await rejection(
				context.auth.authenticate(request, { apiKey: true }),
			);
			expect(error).toBeInstanceOf(StoreFailure);
			expect((error as JanusError).code).toBe('STORE_FAILED');
		});
	}
});
