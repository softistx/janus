import { describe, expect, test } from 'bun:test';
import type { Pkg } from './publish';
import {
	type PublishDeps,
	publishInOrder,
	publishPackage,
} from './publish-package';
import type { Registry } from './publish-registries';

describe('publishPackage', () => {
	const primary: Registry = { label: 'primary', url: 'p', tokenEnv: 'P' };
	const second: Registry = { label: 'second', url: 's', tokenEnv: 'S' };
	const pkg: Pkg = {
		name: '@softistx/x',
		version: '1.0.0',
		dir: '/x',
		deps: new Set(),
	};

	/** `missing` names what each registry lacks; `refusing` those whose publish fails. */
	function setup(
		missing: Registry[],
		refusing: Registry[] = [],
		absent: string[] = [],
	) {
		const published: string[] = [];
		const errors: string[] = [];
		const deps: PublishDeps = {
			registries: [primary, second],
			registriesMissing: async () => missing,
			missingEntryPoints: async () => absent,
			publishTo: async (registry) => {
				published.push(registry.label);
				const ok = !refusing.includes(registry);
				return { ok, output: ok ? '' : 'denied' };
			},
			log: () => {},
			error: (line) => errors.push(line),
		};
		return { deps, published, errors };
	}

	test('both missing, both accept: published to both in order, tagged', async () => {
		const { deps, published } = setup([primary, second]);
		expect(await publishPackage(pkg, deps)).toEqual({
			failed: false,
			published: true,
			tag: '@softistx/x@1.0.0',
		});
		expect(published).toEqual(['primary', 'second']);
	});

	test('missing entry points: failed, nothing published, says to build', async () => {
		const { deps, published, errors } = setup(
			[primary, second],
			[],
			['dist/index.js'],
		);
		expect(await publishPackage(pkg, deps)).toEqual({
			failed: true,
			published: false,
			tag: undefined,
		});
		expect(published).toEqual([]);
		expect(errors.join('\n')).toContain('@softistx/x@1.0.0');
		expect(errors.join('\n')).toContain('dist/index.js');
		expect(errors.join('\n')).toContain('bun run build');
	});

	test('a version already on every registry is not checked', async () => {
		const { deps } = setup([], [], ['dist/index.js']);
		expect((await publishPackage(pkg, deps)).failed).toBe(false);
	});

	test('the primary refuses: never sent to the second, not tagged, failed', async () => {
		const { deps, published, errors } = setup([primary, second], [primary]);
		expect(await publishPackage(pkg, deps)).toEqual({
			failed: true,
			published: false,
			tag: undefined,
		});
		expect(published).toEqual(['primary']);
		expect(errors.join('\n')).toContain(
			'FAILED    @softistx/x@1.0.0 on primary',
		);
	});

	test('the primary accepts, the second refuses: tagged and failed', async () => {
		const { deps, published } = setup([primary, second], [second]);
		expect(await publishPackage(pkg, deps)).toEqual({
			failed: true,
			published: false,
			tag: '@softistx/x@1.0.0',
		});
		expect(published).toEqual(['primary', 'second']);
	});

	test('already on the primary, missing on the second: published and tagged', async () => {
		const { deps, published } = setup([second]);
		expect((await publishPackage(pkg, deps)).tag).toBe('@softistx/x@1.0.0');
		expect(published).toEqual(['second']);
	});

	test('already on the primary, the second refuses: failed, tagged only when a registry took it', async () => {
		const { deps } = setup([second], [second]);
		expect(await publishPackage(pkg, deps)).toEqual({
			failed: true,
			published: false,
			tag: undefined,
		});
	});

	test('already on both: nothing published, no tag', async () => {
		const { deps, published } = setup([]);
		expect(await publishPackage(pkg, deps)).toEqual({
			failed: false,
			published: false,
			tag: undefined,
		});
		expect(published).toEqual([]);
	});

	test('a registry that cannot be asked fails the package and publishes nothing', async () => {
		const { deps, published, errors } = setup([]);
		deps.registriesMissing = async () => {
			throw new Error('npm.softistx.com answered an unreadable document');
		};
		expect(await publishPackage(pkg, deps)).toEqual({
			failed: true,
			published: false,
			tag: undefined,
		});
		expect(published).toEqual([]);
		expect(errors[0]).toContain('unreadable document');
	});
});

describe('publishInOrder', () => {
	const mk = (name: string, ...deps: string[]): Pkg => ({
		name,
		version: '1.0.0',
		dir: `/${name}`,
		deps: new Set(deps),
	});
	const ok = { failed: false, published: true, tag: undefined };

	test('a dependent of a failed package is skipped, not published, and reported', async () => {
		const seen: string[] = [];
		const logs: string[] = [];
		const totals = await publishInOrder(
			[mk('a'), mk('b', 'a'), mk('c', 'b'), mk('d')],
			async (pkg) => {
				seen.push(pkg.name);
				return pkg.name === 'a'
					? { ...ok, failed: true, published: false }
					: ok;
			},
			async () => {},
			(line) => logs.push(line),
		);
		expect(seen).toEqual(['a', 'd']);
		expect(totals).toEqual({ published: 1, failed: 1, skipped: 2 });
		expect(logs.join('\n')).toContain('SKIPPED   b@1.0.0: a did not publish');
		expect(logs.join('\n')).toContain('SKIPPED   c@1.0.0: b did not publish');
	});

	test('announces the tags of the packages that published', async () => {
		const tags: string[] = [];
		await publishInOrder(
			[mk('a')],
			async () => ({ ...ok, tag: 'a@1.0.0' }),
			async (tag) => {
				tags.push(tag);
			},
		);
		expect(tags).toEqual(['a@1.0.0']);
	});
});
