import { describeSuite, fromGlobals, SKIP_REASONS } from '../describe';
import type { ConformanceRunner } from '../types';
import { apiKeyStoreCases } from './cases/keys';
import { apiKeyOutageCases } from './cases/outage';
import type { ApiKeyCase, ApiKeyHarness } from './types';

/** Every case, in the order they are described. */
export const allApiKeyCases: readonly ApiKeyCase[] = [
	...apiKeyStoreCases,
	...apiKeyOutageCases,
];

/** Runs one case against a freshly opened store, and closes it, pass or fail. */
export async function runApiKeyCase(
	apiKeyCase: ApiKeyCase,
	harness: ApiKeyHarness,
): Promise<{ readonly skipped: string } | { readonly passed: true }> {
	const opened = await harness.open();

	try {
		if (apiKeyCase.needs === 'faults' && opened.faults === undefined) {
			return { skipped: SKIP_REASONS.faults };
		}
		await apiKeyCase.run({
			store: opened.store,
			faults: opened.faults ?? null,
		});
		return { passed: true };
	} finally {
		await opened.close?.();
	}
}

/** Describes the whole API key suite under the adapter's test runner. */
export function describeApiKeyStores(options: {
	readonly name: string;
	readonly harness: ApiKeyHarness;
	readonly runner?: ConformanceRunner;
	/** Case ids to skip, each with the reason — reported, never silent. */
	readonly skip?: Readonly<Record<string, string>>;
	readonly faults?: boolean;
}): void {
	describeSuite({
		title: `${options.name} — @nxgt/janus API key conformance`,
		cases: allApiKeyCases,
		run: (apiKeyCase) => runApiKeyCase(apiKeyCase, options.harness),
		runner: options.runner ?? fromGlobals('describeApiKeyStores'),
		skip: options.skip ?? {},
		faults: options.faults,
	});
}
