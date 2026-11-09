import { describeSuite, fromGlobals, SKIP_REASONS } from '../describe';
import type { ConformanceRunner } from '../types';
import { invitationStoreCases } from './cases';
import { invitationOutageCases } from './cases/outage';
import type { InvitationCase, InvitationHarness } from './types';

/** Every case, in the order they are described. */
export const allInvitationCases: readonly InvitationCase[] = [
	...invitationStoreCases,
	...invitationOutageCases,
];

/** Runs one case against a freshly opened store, and closes it, pass or fail. */
export async function runInvitationCase(
	invitationCase: InvitationCase,
	harness: InvitationHarness,
): Promise<{ readonly skipped: string } | { readonly passed: true }> {
	const opened = await harness.open();

	try {
		if (invitationCase.needs === 'faults' && opened.faults === undefined) {
			return { skipped: SKIP_REASONS.faults };
		}
		await invitationCase.run({
			store: opened.store,
			faults: opened.faults ?? null,
		});
		return { passed: true };
	} finally {
		await opened.close?.();
	}
}

/** Describes the whole invitation suite under the adapter's test runner. */
export function describeInvitationStores(options: {
	readonly name: string;
	readonly harness: InvitationHarness;
	readonly runner?: ConformanceRunner;
	/** Case ids to skip, each with the reason — reported, never silent. */
	readonly skip?: Readonly<Record<string, string>>;
	readonly faults?: boolean;
}): void {
	describeSuite({
		title: `${options.name} — @softistx/janus invitation conformance`,
		cases: allInvitationCases,
		run: (invitationCase) => runInvitationCase(invitationCase, options.harness),
		runner: options.runner ?? fromGlobals('describeInvitationStores'),
		skip: options.skip ?? {},
		faults: options.faults,
	});
}
