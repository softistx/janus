import type { ConformanceRunner } from '@softistx/janus/conformance';
import { OAUTH_DEVICE_METHODS } from '../store/methods';
import type { OAuthStore } from '../store/types';
import { clientCases } from './cases/clients';
import { codeCases } from './cases/codes';
import { countingCases } from './cases/counting';
import { detailsCases } from './cases/details';
import { deviceCases } from './cases/device';
import { grantCases } from './cases/grants';
import { listingCases } from './cases/listing';
import { oauthStoreOutageCases } from './cases/outage';
import { requestCases } from './cases/requests';
import { tokenCases } from './cases/tokens';
import { describeSuite, fromGlobals, SKIP_REASONS } from './suite';
import type { OAuthStoreCase, OAuthStoreHarness } from './types';

/** Every case but the outages: what a store must do when it answers. */
export const oauthStoreCases: readonly OAuthStoreCase[] = [
	...clientCases,
	...requestCases,
	...codeCases,
	...detailsCases,
	...grantCases,
	...listingCases,
	...countingCases,
	...tokenCases,
	...deviceCases,
];

/** Every case, in the order they are described. */
export const allOAuthStoreCases: readonly OAuthStoreCase[] = [
	...oauthStoreCases,
	...oauthStoreOutageCases,
];

/** Whether the store implements any of the optional device capability. */
const hasDeviceMethods = (store: OAuthStore) =>
	OAUTH_DEVICE_METHODS.some((method) => store[method] !== undefined);

/**
 * Runs one case against a freshly opened store, and closes it, pass or fail.
 * Answers the reason when the case cannot run on this store.
 *
 * The runner-less layer: a loop over `allOAuthStoreCases` calling this is a
 * conformance run with no test framework at all.
 */
export async function runOAuthStoreCase(
	storeCase: OAuthStoreCase,
	harness: OAuthStoreHarness,
): Promise<{ readonly skipped: string } | { readonly passed: true }> {
	const opened = await harness.open();

	try {
		const needs = [storeCase.needs ?? []].flat();
		if (needs.includes('faults') && opened.faults === undefined) {
			return { skipped: SKIP_REASONS.faults };
		}
		if (needs.includes('device') && !hasDeviceMethods(opened.store)) {
			return { skipped: SKIP_REASONS.device };
		}
		if (
			needs.includes('refreshReuse') &&
			opened.store.claimRefreshReuse === undefined
		) {
			return { skipped: SKIP_REASONS.refreshReuse };
		}
		if (
			needs.includes('chainRevocation') &&
			opened.store.revokeTokenChain === undefined
		) {
			return { skipped: SKIP_REASONS.chainRevocation };
		}
		await storeCase.run({
			store: opened.store,
			faults: opened.faults ?? null,
		});
		return { passed: true };
	} finally {
		await opened.close?.();
	}
}

/**
 * Describes the whole suite under the adapter's test runner.
 *
 * ```ts
 * import { describe, it } from 'bun:test';
 * describeOAuthStores({ name: 'my store', harness, runner: { describe, it } });
 * ```
 *
 * `runner` may be left out under jest, or vitest with `globals: true`: the
 * suite then reads `describe` and `it` from `globalThis`. **Not under `bun
 * test`**, which gives a test file `describe` and `it` as bare identifiers,
 * and not as properties of `globalThis` — so pass them.
 */
export function describeOAuthStores(options: {
	readonly name: string;
	readonly harness: OAuthStoreHarness;
	readonly runner?: ConformanceRunner;
	/** Case ids to skip, each with the reason — reported, never silent. */
	readonly skip?: Readonly<Record<string, string>>;
	/** Declared up front, so the report can say so before the first case runs. */
	readonly faults?: boolean;
}): void {
	describeSuite({
		title: `${options.name} — @softistx/janus-oauth store conformance`,
		cases: allOAuthStoreCases,
		run: (storeCase) => runOAuthStoreCase(storeCase, options.harness),
		runner: options.runner ?? fromGlobals('describeOAuthStores'),
		skip: options.skip ?? {},
		faults: options.faults,
	});
}

export { SKIP_REASONS };
