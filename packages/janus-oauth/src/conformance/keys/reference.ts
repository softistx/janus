import { StoreFailure } from '@softistx/janus';
import {
	createMemorySigningKeys,
	SIGNING_KEY_STORE_METHODS,
	type SigningKeyStore,
	type SigningKeyStoreMethod,
} from '../../keys';
import type { SigningKeyStoreHarness } from './types';

/**
 * The harness for the reference signing-key store: what `self.spec.ts` runs
 * the suite against, and the example an adapter author copies. Its faults are
 * a wrapper (an in-memory map has no network to cut) that fails with
 * `StoreFailure`, as a correct adapter does.
 */
export function referenceSigningKeyStoreHarness(): SigningKeyStoreHarness {
	return {
		async open() {
			const failing = new Set<SigningKeyStoreMethod>();
			const inner = createMemorySigningKeys();
			const wrapped: Record<string, unknown> = { ...inner };
			for (const method of SIGNING_KEY_STORE_METHODS) {
				const call = inner[method] as (...args: unknown[]) => Promise<unknown>;
				wrapped[method] = (...args: unknown[]) =>
					failing.has(method)
						? Promise.reject(
								new StoreFailure(
									`signingKeys.${method}: the store could not answer`,
									{ operation: method },
								),
							)
						: call(...args);
			}
			return {
				store: wrapped as unknown as SigningKeyStore,
				faults: {
					async fail(method: SigningKeyStoreMethod) {
						failing.add(method);
					},
				},
			};
		},
	};
}
