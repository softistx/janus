import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import {
	mkdir,
	mkdtemp,
	realpath,
	rm,
	symlink,
	writeFile,
} from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, relative } from 'node:path';
import { dependentLinks } from './dependents';

let root = '';
const store = () => join(root, 'node_modules/.bun');
const copy = () => join(store(), 'lib@2.0.0/node_modules/lib');

async function link(at: string, target: string): Promise<void> {
	await mkdir(dirname(at), { recursive: true });
	await symlink(relative(dirname(at), target), at);
}

/** Store entry `entry` holding dependency `dep`, linked from package `pkg`. */
async function dependency(pkg: string, dep: string, entry: string) {
	const home = join(store(), entry, 'node_modules');
	await mkdir(join(home, dep), { recursive: true });
	await link(join(root, 'packages', pkg, 'node_modules', dep), join(home, dep));
	return home;
}

beforeEach(async () => {
	root = await mkdtemp(join(tmpdir(), 'dependents-spec-'));
	await mkdir(copy(), { recursive: true });
	root = await realpath(root);
});
afterEach(() => rm(root, { recursive: true, force: true }));

const dirs = () => ['a', 'b'].map((p) => join(root, 'packages', p));

describe('dependentLinks', () => {
	test('finds the link beside a scoped dependency', async () => {
		const home = await dependency('a', '@x/dep', '@x+dep@1.0.0');
		await link(join(home, 'lib'), copy());
		expect(await dependentLinks(root, dirs(), 'lib', copy())).toEqual([
			join(home, 'lib'),
		]);
	});

	test('answers a link reached by two packages once', async () => {
		const home = await dependency('a', 'dep', 'dep@1.0.0');
		await link(join(root, 'packages/b/node_modules/dep'), join(home, 'dep'));
		await link(join(home, 'lib'), copy());
		const found = await dependentLinks(root, dirs(), 'lib', copy());
		expect(found).toEqual([join(home, 'lib')]);
	});

	test('skips an entry that is not a link', async () => {
		const home = await dependency('a', 'dep', 'dep@1.0.0');
		await mkdir(join(home, 'lib'));
		await writeFile(join(home, 'lib/package.json'), '{}');
		expect(await dependentLinks(root, dirs(), 'lib', copy())).toEqual([]);
	});
});
