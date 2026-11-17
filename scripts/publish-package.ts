import { $ } from 'bun';
import type { Pkg } from './publish';
import { missingEntryPoints } from './publish-entry-points';
import {
	publishTo,
	REGISTRIES,
	type Registry,
	registriesMissing,
} from './publish-registries';

/** What one package's publish step came to. */
export type PackageOutcome = {
	/** A registry refused, or could not be asked. */
	failed: boolean;
	/** At least one registry newly took the version, and none refused. */
	published: boolean;
	/**
	 * The tag to create and announce: set when a registry newly took the
	 * version and the primary registry holds it (newly or already). A version
	 * the primary refused is never tagged, nor sent to the next registry.
	 */
	tag: string | undefined;
};

export type PublishDeps = {
	registriesMissing: typeof registriesMissing;
	/** The entry points of the package in `dir` that are not on disk. */
	missingEntryPoints: (dir: string) => Promise<string[]>;
	publishTo: typeof publishTo;
	registries: readonly Registry[];
	log: (line: string) => void;
	error: (line: string) => void;
};

const defaultDeps: PublishDeps = {
	registriesMissing,
	missingEntryPoints: (dir) => missingEntryPoints(dir),
	publishTo,
	registries: REGISTRIES,
	log: console.log,
	error: console.error,
};

/**
 * Publishes one package to every registry that lacks its version, the
 * primary (the first) first. When the primary refuses, the version is not
 * sent to the others: GitHub Packages must never hold a version the primary
 * does not. A registry that cannot be asked fails the package.
 *
 * A version that needs publishing is first checked against the disk: every
 * file its `package.json` points to must exist, else the package fails with
 * nothing published (an unbuilt checkout has no `dist/`). A version already
 * on every registry is not checked.
 */
export async function publishPackage(
	pkg: Pkg,
	deps: PublishDeps = defaultDeps,
): Promise<PackageOutcome> {
	const { log, error, registries } = deps;
	const id = `${pkg.name}@${pkg.version}`;
	const primary = registries[0];
	let missing: readonly Registry[];
	try {
		missing = await deps.registriesMissing(
			pkg.name,
			pkg.version,
			fetch,
			registries,
		);
	} catch (cause) {
		error(`  FAILED    ${id}: ${(cause as Error).message}`);
		return { failed: true, published: false, tag: undefined };
	}
	if (missing.length > 0) {
		const absent = await deps.missingEntryPoints(pkg.dir);
		if (absent.length > 0) {
			error(
				`  FAILED    ${id}: entry points missing (${absent.join(', ')}); ` +
					'run `bun run build` first',
			);
			return { failed: true, published: false, tag: undefined };
		}
	}
	let pushed = 0;
	let failed = false;
	let primaryHolds = primary !== undefined && !missing.includes(primary);
	for (const registry of registries) {
		if (!missing.includes(registry)) {
			log(`  skip      ${id} (already on ${registry.label})`);
			continue;
		}
		const { ok, output } = await deps.publishTo(registry, pkg.dir);
		if (ok) {
			pushed++;
			if (registry === primary) primaryHolds = true;
			log(`  published ${id} to ${registry.label}`);
			continue;
		}
		failed = true;
		error(`  FAILED    ${id} on ${registry.label}`);
		error(
			output
				.trim()
				.split('\n')
				.map((l) => `            ${l}`)
				.join('\n'),
		);
		if (registry === primary) break;
	}
	return {
		failed,
		published: !failed && pushed > 0,
		tag: pushed > 0 && primaryHolds ? id : undefined,
	};
}

/** What a whole run came to. */
export type RunTotals = { published: number; failed: number; skipped: number };

/**
 * Publishes `packages` (already in dependency order), announcing each tag.
 * A package whose workspace dependency failed or was skipped earlier in the
 * run is skipped and reported: a dependent must never land on the registry
 * without its dependency.
 */
export async function publishInOrder(
	packages: readonly Pkg[],
	publish: (pkg: Pkg) => Promise<PackageOutcome>,
	announce: (tag: string, packageName: string) => Promise<void>,
	log: (line: string) => void = console.error,
): Promise<RunTotals> {
	const totals: RunTotals = { published: 0, failed: 0, skipped: 0 };
	const blocked = new Set<string>();
	for (const pkg of packages) {
		const dependency = [...pkg.deps].find((d) => blocked.has(d));
		if (dependency) {
			totals.skipped++;
			blocked.add(pkg.name);
			log(
				`  SKIPPED   ${pkg.name}@${pkg.version}: ${dependency} did not publish`,
			);
			continue;
		}
		const outcome = await publish(pkg);
		if (outcome.failed) {
			totals.failed++;
			blocked.add(pkg.name);
		} else if (outcome.published) totals.published++;
		if (outcome.tag) await announce(outcome.tag, pkg.name);
	}
	return totals;
}

export async function announceTag(
	tag: string,
	packageName: string,
	changesetsOutput: string | undefined,
	root: string,
	append: (
		outputPath: string,
		packageName: string,
		tag: string,
	) => Promise<void>,
): Promise<void> {
	// `changesets/action` pushes this tag straight after, so create it
	// here the way `changeset publish` would. `--force` because a re-run
	// after a partial failure must not stop on a tag it already made.
	const tagged = await $`git tag --force ${tag}`.cwd(root).quiet().nothrow();
	if (tagged.exitCode !== 0) {
		console.error(`  warning   could not tag ${tag}`);
		console.error(`            ${tagged.stderr.toString().trim()}`);
	}

	// v1 parsed this stdout line; keep it so a leftover runner still
	// creates GitHub releases. v2 reads `$CHANGESETS_OUTPUT` instead.
	console.log(`New tag: ${tag}`);
	if (changesetsOutput) {
		await append(changesetsOutput, packageName, tag);
	}
}
