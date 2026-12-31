import type { ConformanceRunner } from '@softistx/janus/conformance';

/** Why a case did not run. A skip is always reported with its reason, never silent. */
export const SKIP_REASONS = {
	faults:
		'faults not provided: the outage invariant is not proven for this adapter',
	device:
		'device capability not implemented: the optional device authorization methods are absent',
	refreshReuse:
		'claimRefreshReuse not implemented: the store cannot be used with lifetimes.refreshReuseGrace',
	chainRevocation:
		'revokeTokenChain not implemented: revoking a refresh token ends its whole grant',
} as const;

// ─── A copy of @softistx/janus/conformance's, which does not export them ──────
// Recorded in the root AGENTS.md, "Deliberate duplications": change one,
// change both.

/** What any suite's case declares, as far as describing it goes. */
interface DescribedCase {
	readonly id: string;
	readonly group: string;
	readonly name: string;
	readonly needs?: string | readonly string[];
}

/** What a described case needs, as a list, whether it named one thing or several. */
function needsList(described: DescribedCase): readonly string[] {
	const { needs } = described;
	return needs === undefined ? [] : typeof needs === 'string' ? [needs] : needs;
}

/**
 * Describes one suite's cases, grouped, under a runner, so a skip, an
 * unproven outage and a missing runner read the same as in `@softistx/janus`'s
 * suites.
 */
export function describeSuite<C extends DescribedCase>(options: {
	readonly title: string;
	readonly cases: readonly C[];
	readonly run: (
		conformanceCase: C,
	) => Promise<{ readonly skipped: string } | { readonly passed: true }>;
	readonly runner: ConformanceRunner;
	readonly skip: Readonly<Record<string, string>>;
	readonly faults: boolean | undefined;
}): void {
	const { runner, skip, cases } = options;
	const groups = [...new Set(cases.map((c) => c.group))];

	const title =
		options.faults === false
			? `${options.title} (WITHOUT faults: ${SKIP_REASONS.faults})`
			: options.title;

	runner.describe(title, () => {
		for (const group of groups) {
			runner.describe(group, () => {
				for (const conformanceCase of cases.filter((c) => c.group === group)) {
					const reason = skip[conformanceCase.id];
					if (reason !== undefined) {
						runner.it.skip(
							`${conformanceCase.name} — skipped: ${reason}`,
							async () => {},
						);
						continue;
					}
					if (
						needsList(conformanceCase).includes('faults') &&
						options.faults === false
					) {
						runner.it.skip(
							`${conformanceCase.name} — skipped: ${SKIP_REASONS.faults}`,
							async () => {},
						);
						continue;
					}

					runner.it(conformanceCase.name, async () => {
						const outcome = await options.run(conformanceCase);
						if ('skipped' in outcome) {
							process.emitWarning(
								`${conformanceCase.id} skipped: ${outcome.skipped}`,
								{ code: 'JANUS_CONFORMANCE_SKIPPED' },
							);
						}
					});
				}
			});
		}
	});
}

export function fromGlobals(where: string): ConformanceRunner {
	const globals = globalThis as {
		describe?: ConformanceRunner['describe'];
		it?: ConformanceRunner['it'];
	};

	if (
		typeof globals.describe !== 'function' ||
		typeof globals.it !== 'function'
	) {
		throw new TypeError(
			`${where}: no test runner on globalThis — pass runner: { describe, it } (under bun test: import them from 'bun:test')`,
		);
	}

	return { describe: globals.describe, it: globals.it };
}
