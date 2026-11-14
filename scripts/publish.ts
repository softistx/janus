#!/usr/bin/env bun
/**
 * Publishes every package whose current version is not on the registry yet,
 * in dependency order, with `bun publish`.
 *
 * This exists instead of `changeset publish` because Changesets shells out to
 * `npm publish`, and Bun is the package manager for this repository: the
 * lockfile is `bun.lock`, `bun pm pack` is what rewrites `workspace:*` into a
 * real version, and `verify:artifacts` reproduces a Bun install specifically.
 * Publishing with a different package manager than the one everything else is
 * verified against is how you ship an artifact nobody tested.
 *
 * `changeset version` still does the versioning and the changelogs — it is
 * pure bookkeeping and touches no registry. Only the publish step is ours.
 *
 * Output format: every published package prints `New tag: <name>@<version>`
 * (what `changesets/action@v1` parsed) and, when `$CHANGESETS_OUTPUT` is set,
 * appends one NDJSON `git-tag` event for `@v2`. Do not drop either without
 * checking the action version in `.github/workflows/release.yml`. The action
 * then pushes that tag, so it has to *exist*. `changeset publish` creates it;
 * announcing one without creating it fails the release after every package is
 * already on the registry, which is the worst place to fail.
 *
 * Every version goes to both registries for 30 days (owner, 2026-11-14,
 * SteveGT96/nxgt-docker#58): npm.softistx.com first, then GitHub Packages,
 * each checked and skipped on its own (`publish-registries.ts`). Credentials
 * are `$NPM_REGISTRY_PUBLISH_TOKEN` and `$GITHUB_TOKEN`. Nothing is written to
 * `~/.npmrc`.
 */

import { appendFile } from 'node:fs/promises';
import { join } from 'node:path';
import { $ } from 'bun';
import {
	publishTo,
	REGISTRIES,
	type Registry,
	registriesMissing,
} from './publish-registries';

/** One NDJSON event `changesets/action@v2` reads from `$CHANGESETS_OUTPUT`. */
export function changesetsGitTagEvent(
	packageName: string,
	tag: string,
): string {
	return `${JSON.stringify({ type: 'git-tag', tag, packageName })}\n`;
}

export async function appendChangesetsOutput(
	outputPath: string,
	packageName: string,
	tag: string,
): Promise<void> {
	await appendFile(outputPath, changesetsGitTagEvent(packageName, tag));
}

const ROOT = new URL('..', import.meta.url).pathname.replace(/\/$/, '');

export type Pkg = {
	name: string;
	version: string;
	dir: string;
	deps: Set<string>;
};

export async function readPackages(root: string = ROOT): Promise<Pkg[]> {
	const pkgs: Pkg[] = [];
	for (const rel of [
		...new Bun.Glob('packages/*/package.json').scanSync(root),
	].sort()) {
		const m = await Bun.file(join(root, rel)).json();
		if (m.private) continue;
		const deps = new Set<string>();
		for (const field of ['dependencies', 'peerDependencies']) {
			for (const dep of Object.keys(m[field] ?? {})) {
				if (dep.startsWith('@softistx/')) deps.add(dep);
			}
		}
		pkgs.push({
			name: m.name,
			version: m.version,
			dir: join(root, rel.replace(/\/package\.json$/, '')),
			deps,
		});
	}
	return pkgs;
}

/** Dependencies first, so a consumer is never on the registry before its dependency. */
export function inDependencyOrder(pkgs: Pkg[]): Pkg[] {
	const byName = new Map(pkgs.map((p) => [p.name, p]));
	const done = new Set<string>();
	const order: Pkg[] = [];
	while (order.length < pkgs.length) {
		const ready = pkgs.filter(
			(p) =>
				!done.has(p.name) &&
				[...p.deps].every((d) => !byName.has(d) || done.has(d)),
		);
		if (ready.length === 0) {
			const stuck = pkgs.filter((p) => !done.has(p.name)).map((p) => p.name);
			throw new Error(`dependency cycle between: ${stuck.join(', ')}`);
		}
		for (const p of ready) {
			order.push(p);
			done.add(p.name);
		}
	}
	return order;
}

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
	publishTo: typeof publishTo;
	registries: readonly Registry[];
	log: (line: string) => void;
	error: (line: string) => void;
};

const defaultDeps: PublishDeps = {
	registriesMissing,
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

async function announceTag(
	tag: string,
	packageName: string,
	changesetsOutput: string | undefined,
): Promise<void> {
	// `changesets/action` pushes this tag straight after, so create it
	// here the way `changeset publish` would. `--force` because a re-run
	// after a partial failure must not stop on a tag it already made.
	const tagged = await $`git tag --force ${tag}`.cwd(ROOT).quiet().nothrow();
	if (tagged.exitCode !== 0) {
		console.error(`  warning   could not tag ${tag}`);
		console.error(`            ${tagged.stderr.toString().trim()}`);
	}

	// v1 parsed this stdout line; keep it so a leftover runner still
	// creates GitHub releases. v2 reads `$CHANGESETS_OUTPUT` instead.
	console.log(`New tag: ${tag}`);
	if (changesetsOutput) {
		await appendChangesetsOutput(changesetsOutput, packageName, tag);
	}
}

async function main(): Promise<void> {
	const packages = inDependencyOrder(await readPackages());
	let published = 0;
	let failed = 0;
	const changesetsOutput = process.env['CHANGESETS_OUTPUT'];

	for (const pkg of packages) {
		const outcome = await publishPackage(pkg);
		if (outcome.failed) failed++;
		else if (outcome.published) published++;
		if (outcome.tag) await announceTag(outcome.tag, pkg.name, changesetsOutput);
	}

	console.log(
		`\n${published} published, ${failed} failed, ` +
			`${packages.length - published - failed} already up to date.`,
	);

	if (failed > 0) {
		console.error(
			'\nA publish failed. A 401 or 403 means $NPM_REGISTRY_PUBLISH_TOKEN\n' +
				'(npm.softistx.com) or $GITHUB_TOKEN (`packages: write`, GitHub\n' +
				'Packages) lacks access. See AGENTS.md.',
		);
		process.exit(1);
	}
}

if (import.meta.main) {
	await main();
}
