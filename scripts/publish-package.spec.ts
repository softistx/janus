import { describe, expect, test } from 'bun:test';
import type { Pkg } from './publish';
import {
	type PublishDeps,
	publishInOrder,
	publishPackage,
} from './publish-package';

describe('publishPackage', () => {
	const pkg: Pkg = {
		name: '@softistx/x',
		version: '1.0.0',
		dir: '/x',
		deps: new Set(),
	};

	/** `onNpm`: the version is already there; `refusing`: the publish fails. */
	function setup(onNpm: boolean, refusing = false, absent: string[] = []) {
		let published = 0;
		const errors: string[] = [];
		const deps: PublishDeps = {
			isPublished: async () => onNpm,
			missingEntryPoints: async () => absent,
			publishTo: async () => {
				published++;
				return { ok: !refusing, output: refusing ? 'denied' : '' };
			},
			sleep: async () => {},
			log: () => {},
			error: (line) => errors.push(line),
		};
		return { deps, published: () => published, errors };
	}

	test('missing on npmjs, accepted: published and tagged', async () => {
		const { deps, published } = setup(false);
		expect(await publishPackage(pkg, deps)).toEqual({
			failed: false,
			published: true,
			tag: '@softistx/x@1.0.0',
		});
		expect(published()).toBe(1);
	});

	test('missing entry points: failed, nothing published, says to build', async () => {
		const { deps, published, errors } = setup(false, false, ['dist/index.js']);
		expect(await publishPackage(pkg, deps)).toEqual({
			failed: true,
			published: false,
			tag: undefined,
		});
		expect(published()).toBe(0);
		expect(errors.join('\n')).toContain('@softistx/x@1.0.0');
		expect(errors.join('\n')).toContain('dist/index.js');
		expect(errors.join('\n')).toContain('bun run build');
	});

	test('a version already on npmjs is skipped without checking the disk', async () => {
		const { deps, published } = setup(true, false, ['dist/index.js']);
		expect(await publishPackage(pkg, deps)).toEqual({
			failed: false,
			published: false,
			tag: undefined,
		});
		expect(published()).toBe(0);
	});

	test('npmjs refuses: failed, not tagged, the output shown', async () => {
		const { deps, errors } = setup(false, true);
		expect(await publishPackage(pkg, deps)).toEqual({
			failed: true,
			published: false,
			tag: undefined,
		});
		expect(errors.join('\n')).toContain('FAILED    @softistx/x@1.0.0 on npmjs');
		expect(errors.join('\n')).toContain('denied');
	});

	/** The publish is refused with `output`; npmjs shows the version on read `from`. */
	function refusedWith(output: string, from = Number.POSITIVE_INFINITY) {
		const { deps, errors } = setup(false);
		let reads = 0;
		const waits: number[] = [];
		deps.publishTo = async () => ({ ok: false, output });
		deps.isPublished = async () => ++reads >= from;
		deps.sleep = async (ms) => {
			waits.push(ms);
		};
		const waited = () => waits.reduce((sum, ms) => sum + ms, 0);
		return { deps, errors, waits, waited };
	}
	const skipped = { failed: false, published: false, tag: undefined };
	const staged =
		'error: 409 Conflict: Cannot publish over previously staged version "1.0.0".';

	test('npmjs already published this version: skipped at once, not failed', async () => {
		const { deps, errors, waits } = refusedWith(
			'error: 403 Forbidden: You cannot publish over the previously published versions: 1.0.0.',
		);
		expect(await publishPackage(pkg, deps)).toEqual(skipped);
		expect(waits).toEqual([]);
		expect(errors).toEqual([]);
	});

	test('a staged version that becomes visible is skipped, not failed', async () => {
		// Read 1 is the one before the publish.
		const { deps, errors, waits } = refusedWith(staged, 4);
		expect(await publishPackage(pkg, deps)).toEqual(skipped);
		expect(waits).toEqual([15_000, 15_000, 15_000]);
		expect(errors).toEqual([]);
	});

	test('a staged version still not visible after 5 minutes fails the package', async () => {
		const { deps, errors, waited } = refusedWith(staged);
		expect(await publishPackage(pkg, deps)).toEqual({
			failed: true,
			published: false,
			tag: undefined,
		});
		expect(waited()).toBe(300_000);
		expect(errors.join('\n')).toContain(
			'FAILED    @softistx/x@1.0.0: npmjs holds it as staged, not visible after 5 minutes',
		);
		expect(errors.join('\n')).toContain(staged);
	});

	test('a read that fails while waiting for a staged version is tried again', async () => {
		const { deps } = refusedWith(staged);
		let reads = 0;
		deps.isPublished = async () => {
			reads++;
			if (reads === 2) throw new Error('npmjs did not answer');
			return reads >= 3;
		};
		expect(await publishPackage(pkg, deps)).toEqual(skipped);
	});

	test.each([
		'Cannot publish over previously staged version "11.0.0".',
		'You cannot publish over the previously published versions: 1.0.0-next.1.',
		'You cannot publish over the previously published versions: 1.0.01.',
		'403 Forbidden: you do not have permission to publish 1.0.0',
	])(
		'a refusal that is not about this version still fails (%s)',
		async (output) => {
			const { deps, errors } = setup(false);
			deps.publishTo = async () => ({ ok: false, output });
			expect((await publishPackage(pkg, deps)).failed).toBe(true);
			expect(errors.join('\n')).toContain(output);
		},
	);

	test('a registry that cannot be asked fails the package and publishes nothing', async () => {
		const { deps, published, errors } = setup(false);
		deps.isPublished = async () => {
			throw new Error('npmjs answered an unreadable document');
		};
		expect(await publishPackage(pkg, deps)).toEqual({
			failed: true,
			published: false,
			tag: undefined,
		});
		expect(published()).toBe(0);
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
