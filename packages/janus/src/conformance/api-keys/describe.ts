import { describeSuite, fromGlobals, SKIP_REASONS } from '../describe';
import type { ConformanceRunner } from '../types';
import { apiKeyStoreCases } from './cases';
import { apiKeyOutageCases } from './cases/outage';
import type {
	ApiKeyCase,
	ApiKeyHarness,
	ApiKeyNeed,
	OpenedApiKeys,
} from './types';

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
		const missing = missingNeed(apiKeyCase, opened);
		if (missing !== null) return { skipped: SKIP_REASONS[missing] };
		await apiKeyCase.run({
			store: opened.store,
			faults: opened.faults ?? null,
		});
		return { passed: true };
	} finally {
		await opened.close?.();
	}
}

/** The first thing the case needs that this store or harness lacks, or `null`. */
function missingNeed(
	apiKeyCase: ApiKeyCase,
	opened: OpenedApiKeys,
):
	| 'faults'
	| 'apiKeysBound'
	| 'apiKeysUserBound'
	| 'apiKeysExpiryNotice'
	| 'apiKeysUpdate'
	| null {
	const needs: readonly ApiKeyNeed[] =
		apiKeyCase.needs === undefined
			? []
			: typeof apiKeyCase.needs === 'string'
				? [apiKeyCase.needs]
				: apiKeyCase.needs;
	const { store } = opened;
	for (const need of needs) {
		if (need === 'faults' && opened.faults === undefined) return 'faults';
		if (need === 'bound' && store.listBoundApiKeys === undefined) {
			return 'apiKeysBound';
		}
		if (need === 'userBound' && store.listUserBoundApiKeys === undefined) {
			return 'apiKeysUserBound';
		}
		if (need === 'expiryNotice' && store.listExpiringApiKeys === undefined) {
			return 'apiKeysExpiryNotice';
		}
		if (need === 'update' && store.updateApiKey === undefined) {
			return 'apiKeysUpdate';
		}
	}
	return null;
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
		title: `${options.name} — @softistx/janus API key conformance`,
		cases: allApiKeyCases,
		run: (apiKeyCase) => runApiKeyCase(apiKeyCase, options.harness),
		runner: options.runner ?? fromGlobals('describeApiKeyStores'),
		skip: options.skip ?? {},
		faults: options.faults,
	});
}
