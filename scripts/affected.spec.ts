import { describe, expect, test } from 'bun:test';
import { affected, readNodes, usesRedis } from './affected';
import { ROOT } from './artifacts/packages';

describe('affected', () => {
	const at = (dir: string) => `${ROOT}/${dir}`;
	const nodes = [
		{ name: '@softistx/janus', dir: at('packages/janus'), needs: [] },
		{
			name: '@softistx/janus-hono',
			dir: at('packages/janus-hono'),
			needs: ['@softistx/janus'],
		},
		{
			name: '@softistx/janus-kit',
			dir: at('packages/janus-kit'),
			needs: ['@softistx/janus', '@softistx/janus-hono'],
		},
		{ name: '@softistx/janus-mail', dir: at('packages/janus-mail'), needs: [] },
	];
	const names = (changed: string[]) => [...(affected(nodes, changed) ?? [])];

	test('a package and everything that needs it, transitively', () => {
		expect(names(['packages/janus/src/a.ts']).sort()).toEqual([
			'@softistx/janus',
			'@softistx/janus-hono',
			'@softistx/janus-kit',
		]);
		expect(names(['packages/janus-hono/README.md']).sort()).toEqual([
			'@softistx/janus-hono',
			'@softistx/janus-kit',
		]);
	});

	test('a leaf runs alone', () => {
		expect(names(['packages/janus-mail/src/a.ts'])).toEqual([
			'@softistx/janus-mail',
		]);
	});

	test('docs, changesets and notes run nothing', () => {
		expect(
			names(['docs/guide.md', '.changeset/x.md', 'AGENTS.md', 'LICENSE']),
		).toEqual([]);
	});

	test('a root file runs everything', () => {
		for (const file of [
			'bun.lock',
			'package.json',
			'tsconfig.base.json',
			'biome.json',
			'build.ts',
			'.github/workflows/ci.yml',
			'scripts/affected.ts',
		]) {
			expect(affected(nodes, [file])).toBeUndefined();
		}
		expect(
			affected(nodes, ['packages/janus-mail/a.ts', 'bun.lock']),
		).toBeUndefined();
	});

	test('a path under packages/ that no package owns runs everything', () => {
		expect(affected(nodes, ['packages/gone/a.ts'])).toBeUndefined();
	});
});

describe('readNodes', () => {
	test('reads the workspace, a sibling needing the ones it names', async () => {
		const all = await readNodes();
		for (const node of all) expect(node.name).toStartWith('@softistx/');
		const kit = all.find((node) => node.name === '@softistx/janus-kit');
		expect(kit?.needs).toContain('@softistx/janus');
	});

	test('only packages with a Redis in their specs ask for the build', async () => {
		const all = await readNodes();
		const redis = async (name: string) => {
			const node = all.find((n) => n.name === name);
			return node === undefined ? undefined : usesRedis(node);
		};
		expect(await redis('@softistx/janus-redis')).toBe(true);
		expect(await redis('@softistx/janus-kit')).toBe(true);
		expect(await redis('@softistx/janus')).toBe(false);
	});
});
