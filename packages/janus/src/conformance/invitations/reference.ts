import { createMemoryInvitations } from '../../auth/port/memory';
import type { InvitationStore } from '../../auth/port/types';
import { StoreFailure } from '../../errors/janus-error';
import type { InvitationHarness } from './types';

/** The reference store, with faults: what the suite proves itself against. */
export function referenceInvitationHarness(): InvitationHarness {
	return {
		async open() {
			const failing = new Set<string>();
			const inner = createMemoryInvitations();
			const store = Object.fromEntries(
				Object.entries(inner).map(([method, fn]) => [
					method,
					(...args: unknown[]) =>
						failing.has(method)
							? Promise.reject(
									new StoreFailure(
										`invitations.${method}: the store could not answer`,
										{ slot: 'invitations', operation: method },
									),
								)
							: (fn as (...a: unknown[]) => unknown).apply(inner, args),
				]),
			) as unknown as InvitationStore;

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
