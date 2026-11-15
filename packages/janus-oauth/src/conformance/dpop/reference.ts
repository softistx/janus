import { fixedClock, StoreFailure } from '@softistx/janus';
import { createMemoryDPoPReplayCache } from '../../dpop/replay';
import type { DPoPReplayHarness } from './types';

/**
 * The harness for the reference replay cache: what `self.spec.ts` runs the
 * suite against, and the example an adapter author copies. Its fault is a
 * wrapper that fails with `StoreFailure`, as a correct adapter does.
 */
export function referenceDPoPReplayHarness(): DPoPReplayHarness {
	return {
		async open() {
			const clock = fixedClock(Date.UTC(2026, 0, 1));
			const inner = createMemoryDPoPReplayCache(clock);
			let failing = false;
			return {
				cache: {
					spend: (key, expiresAt) =>
						failing
							? Promise.reject(
									new StoreFailure(
										'dpopReplay.spend: the cache could not answer',
										{
											operation: 'spend',
										},
									),
								)
							: inner.spend(key, expiresAt),
				},
				now: () => clock.now(),
				advance: async (ms) => clock.advance(ms),
				faults: {
					async fail() {
						failing = true;
					},
				},
			};
		},
	};
}
