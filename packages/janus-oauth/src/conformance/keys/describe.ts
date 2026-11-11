import type { ConformanceRunner } from '@softistx/janus/conformance';
import { describeSuite, fromGlobals, SKIP_REASONS } from '../suite';
import { signingKeyCases } from './cases';
import { signingKeyOutageCases } from './outage';
import type { SigningKeyStoreCase, SigningKeyStoreHarness } from './types';

export { signingKeyCases, signingKeyOutageCases };

/** Every case, in the order they are described. */
export const allSigningKeyStoreCases: readonly SigningKeyStoreCase[] = [
	...signingKeyCases,
	...signingKeyOutageCases,
];

/** Runs one case against a freshly opened store, and closes it, pass or fail. */
export async function runSigningKeyStoreCase(
	storeCase: SigningKeyStoreCase,
	harness: SigningKeyStoreHarness,
): Promise<{ readonly skipped: string } | { readonly passed: true }> {
	const opened = await harness.open();
	try {
		if (storeCase.needs === 'faults' && opened.faults === undefined) {
			return { skipped: SKIP_REASONS.faults };
		}
		await storeCase.run({ store: opened.store, faults: opened.faults ?? null });
		return { passed: true };
	} finally {
		await opened.close?.();
	}
}

/**
 * Describes the whole signing-key suite under the adapter's test runner.
 *
 * ```ts
 * import { describe, it } from 'bun:test';
 * describeSigningKeyStores({ name: 'my keys', harness, runner: { describe, it } });
 * ```
 */
export function describeSigningKeyStores(options: {
	readonly name: string;
	readonly harness: SigningKeyStoreHarness;
	readonly runner?: ConformanceRunner;
	/** Case ids to skip, each with the reason — reported, never silent. */
	readonly skip?: Readonly<Record<string, string>>;
	/** Declared up front, so the report can say so before the first case runs. */
	readonly faults?: boolean;
}): void {
	describeSuite({
		title: `${options.name} — @softistx/janus-oauth signing-key store conformance`,
		cases: allSigningKeyStoreCases,
		run: (storeCase) => runSigningKeyStoreCase(storeCase, options.harness),
		runner: options.runner ?? fromGlobals('describeSigningKeyStores'),
		skip: options.skip ?? {},
		faults: options.faults,
	});
}
