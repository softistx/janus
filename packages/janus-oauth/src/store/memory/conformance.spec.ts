import { describe, it } from 'bun:test';
import { describeOAuthStores } from '../../conformance/describe';
import { createMemoryOAuthStore } from './index';

/**
 * The shared suite against the memory store itself, unwrapped. `self.spec.ts`
 * runs it against a wrapper that injects outages, and a wrapper proves the
 * wrapper: here the store answers as `createMemoryOAuthStore` builds it, so the
 * outage cases (which need faults an in-memory map cannot have) are reported as
 * skipped and every other case runs, a case that is wrong failing here before a
 * real store sees it.
 */
describeOAuthStores({
	name: 'the memory store',
	runner: { describe, it },
	faults: false,
	harness: {
		async open() {
			return { store: createMemoryOAuthStore() };
		},
	},
});
