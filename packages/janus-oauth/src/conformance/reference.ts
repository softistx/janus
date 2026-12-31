import { StoreFailure } from '@softistx/janus';
import { createMemoryOAuthStore } from '../store/memory';
import {
	OAUTH_DEVICE_METHODS,
	OAUTH_SESSION_REVOCATION_METHODS,
	OAUTH_STORE_METHODS,
	OAUTH_UNDO_METHODS,
	type OAuthOptionalStoreMethod,
	type OAuthStoreMethod,
} from '../store/methods';
import type { OAuthStore } from '../store/types';
import type { OAuthStoreHarness } from './types';

/**
 * The harness for the reference store: what `self.spec.ts` runs the suite
 * against, and **the example an adapter author copies**.
 *
 * Its faults are a wrapper, because an in-memory map has no network to cut —
 * which is exactly what `OAuthStoreFaults` tells an adapter not to do: a
 * wrapper proves the wrapper. For the reference store there is nothing
 * underneath to prove, and it fails the way a correct adapter does, with
 * `StoreFailure`.
 */
const OPTIONAL_METHODS: readonly OAuthOptionalStoreMethod[] = [
	'listClients',
	'countClients',
	'listClientGrants',
	'revokeClientGrants',
	'listBoundGrants',
	'listGrantsBySid',
	...OAUTH_DEVICE_METHODS,
	...OAUTH_UNDO_METHODS,
	...OAUTH_SESSION_REVOCATION_METHODS,
	'claimRefreshReuse',
	'revokeTokenChain',
];

export function referenceOAuthStoreHarness(): OAuthStoreHarness {
	return {
		async open() {
			const failing = new Set<OAuthStoreMethod | OAuthOptionalStoreMethod>();
			const inner = createMemoryOAuthStore();
			const wrapped: Record<string, unknown> = { ...inner };
			for (const method of [...OAUTH_STORE_METHODS, ...OPTIONAL_METHODS]) {
				const call = inner[method] as (...args: unknown[]) => Promise<unknown>;
				wrapped[method] = (...args: unknown[]) =>
					failing.has(method)
						? Promise.reject(
								new StoreFailure(
									`oauthStore.${method}: the store could not answer`,
									{ operation: method },
								),
							)
						: call(...args);
			}

			return {
				store: wrapped as unknown as OAuthStore,
				faults: {
					async fail(method: OAuthStoreMethod | OAuthOptionalStoreMethod) {
						failing.add(method);
					},
				},
			};
		},
	};
}
