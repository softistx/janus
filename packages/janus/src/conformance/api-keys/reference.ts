import { createMemoryApiKeys } from '../../auth/port/memory';
import type { ApiKeyStore } from '../../auth/port/types';
import { StoreFailure } from '../../errors/janus-error';
import type { ApiKeyHarness } from './types';

/** The reference store, with faults: what the suite proves itself against. */
export function referenceApiKeyHarness(): ApiKeyHarness {
	return {
		async open() {
			const failing = new Set<string>();
			const inner = createMemoryApiKeys();
			const store = Object.fromEntries(
				Object.entries(inner).map(([method, fn]) => [
					method,
					(...args: unknown[]) =>
						failing.has(method)
							? Promise.reject(
									new StoreFailure(
										`apiKeys.${method}: the store could not answer`,
										{ slot: 'apiKeys', operation: method },
									),
								)
							: (fn as (...a: unknown[]) => unknown).apply(inner, args),
				]),
			) as unknown as ApiKeyStore;

			return {
				store,
				faults: {
					async fail(method) {
						failing.add(method);
					},
				},
			};
		},
	};
}
