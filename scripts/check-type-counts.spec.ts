import { afterAll, describe, expect, test } from 'bun:test';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
	countedSection,
	measuredCount,
	numberFromWords,
	read,
	refusals,
	statedCount,
} from './check-type-counts';

describe('numberFromWords', () => {
	test('reads the numbers a README writes in words', () => {
		expect(numberFromWords('Three')).toBe(3);
		expect(numberFromWords('Sixty-seven')).toBe(67);
		expect(numberFromWords('One hundred and seventy-one')).toBe(171);
		expect(numberFromWords('Three hundred and three')).toBe(303);
		expect(numberFromWords('two hundred')).toBe(200);
	});

	test('refuses what is not a number', () => {
		expect(numberFromWords('Plausible')).toBeNull();
		expect(numberFromWords('')).toBeNull();
	});
});

describe('statedCount', () => {
	test('reads a bold lead and a plain one', () => {
		expect(
			statedCount('**Forty-five plausible mistakes, forty-five refused**'),
		).toBe(45);
		expect(statedCount('Eight plausible mistakes are refused')).toBe(8);
	});

	test('stops at the words before the number', () => {
		expect(
			statedCount(
				' * what it refuses.\n *\n * **Fifty-seven plausible mistakes**',
			),
		).toBe(57);
		expect(
			statedCount('there are three hundred and three plausible mistakes'),
		).toBe(303);
	});

	test('is null when nothing is stated', () => {
		expect(statedCount('no count here')).toBeNull();
	});
});

describe('measuredCount', () => {
	test('counts directives, not mentions of the word', () => {
		const source = [
			'/**',
			' * `@ts-expect-error` is the unit of measurement.',
			' */',
			'\t// @ts-expect-error the id is a string',
			'// @ts-expect-error',
			'const a = 1; // @ts-expect-error trailing is not a directive line',
		].join('\n');
		expect(measuredCount(source)).toBe(2);
	});
});

describe('countedSection', () => {
	test('cuts the section at the next heading', () => {
		const readme =
			'## A\nx\n## Type safety, counted\nTwo plausible mistakes\n## Licence\nMIT';
		expect(countedSection(readme)).toBe('Two plausible mistakes\n');
		expect(countedSection('## A\n')).toBeNull();
	});
});

describe('refusals', () => {
	test('names a folder whose stated count is not the measure', () => {
		expect(
			refusals([
				{ path: 'a', measured: 172, stated: 171 },
				{ path: 'b', measured: 3, stated: 3 },
				{ path: 'c', measured: 3, stated: null },
			]),
		).toEqual(['a: states 171, measures 172 @ts-expect-error']);
	});

	test('names a package whose README states no count', () => {
		expect(refusals([], ['packages/x'])).toHaveLength(1);
	});
});

describe('read', () => {
	const dirs: string[] = [];
	afterAll(async () => {
		await Promise.all(dirs.map((dir) => rm(dir, { recursive: true })));
	});

	test('reads a package and its sub-folders with a fixtures.ts', async () => {
		const root = await mkdtemp(join(tmpdir(), 'type-counts-'));
		dirs.push(root);
		const pkg = join(root, 'packages', 'p');
		await mkdir(join(pkg, 'test', 'types', 'sub'), { recursive: true });
		await writeFile(
			join(pkg, 'README.md'),
			'## Type safety, counted\n\n**Three plausible mistakes, three refused.**\n',
		);
		await writeFile(
			join(pkg, 'test', 'types', 'a.ts'),
			'// @ts-expect-error one\n',
		);
		await writeFile(
			join(pkg, 'test', 'types', 'sub', 'fixtures.ts'),
			'/**\n * **Two plausible mistakes, two refused**\n */\n',
		);
		await writeFile(
			join(pkg, 'test', 'types', 'sub', 'b.ts'),
			'// @ts-expect-error one\n// @ts-expect-error two\n',
		);
		const { folders, missing } = await read(root);
		expect(missing).toEqual([]);
		expect(folders).toEqual([
			{ path: 'packages/p/test/types', measured: 3, stated: 3 },
			{ path: 'packages/p/test/types/sub', measured: 2, stated: 2 },
		]);
		expect(refusals(folders, missing)).toEqual([]);
	});
});
