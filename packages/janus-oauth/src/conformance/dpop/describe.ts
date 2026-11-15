import type { ConformanceRunner } from '@softistx/janus/conformance';
import { describeSuite, fromGlobals, SKIP_REASONS } from '../suite';
import { dpopReplayCases, dpopReplayOutageCases } from './cases';
import type { DPoPReplayCase, DPoPReplayHarness } from './types';

export { dpopReplayCases, dpopReplayOutageCases };

/** Every case, in the order they are described. */
export const allDPoPReplayCases: readonly DPoPReplayCase[] = [
	...dpopReplayCases,
	...dpopReplayOutageCases,
];

/** Runs one case against a freshly opened cache, and closes it, pass or fail. */
export async function runDPoPReplayCase(
	replayCase: DPoPReplayCase,
	harness: DPoPReplayHarness,
): Promise<{ readonly skipped: string } | { readonly passed: true }> {
	const opened = await harness.open();
	try {
		if (replayCase.needs === 'faults' && opened.faults === undefined) {
			return { skipped: SKIP_REASONS.faults };
		}
		await replayCase.run({
			cache: opened.cache,
			now: () => opened.now(),
			advance: (ms) => opened.advance(ms),
			faults: opened.faults ?? null,
		});
		return { passed: true };
	} finally {
		await opened.close?.();
	}
}

/**
 * Describes the whole DPoP replay-cache suite under the adapter's test runner.
 *
 * ```ts
 * import { describe, it } from 'bun:test';
 * describeDPoPReplayCaches({ name: 'my cache', harness, runner: { describe, it } });
 * ```
 */
export function describeDPoPReplayCaches(options: {
	readonly name: string;
	readonly harness: DPoPReplayHarness;
	readonly runner?: ConformanceRunner;
	/** Case ids to skip, each with the reason — reported, never silent. */
	readonly skip?: Readonly<Record<string, string>>;
	/** Declared up front, so the report can say so before the first case runs. */
	readonly faults?: boolean;
}): void {
	describeSuite({
		title: `${options.name} — @softistx/janus-oauth DPoP replay-cache conformance`,
		cases: allDPoPReplayCases,
		run: (replayCase) => runDPoPReplayCase(replayCase, options.harness),
		runner: options.runner ?? fromGlobals('describeDPoPReplayCaches'),
		skip: options.skip ?? {},
		faults: options.faults,
	});
}
