import { describe, expect, test } from 'bun:test';
import { mkdir, readlink, symlink } from 'node:fs/promises';
import { dirname, join, relative } from 'node:path';
import { runOnFloor } from './run-on-peer-floor';
import { isolatedInstallPerCase, write } from './run-on-peer-floor.fixtures';

const install = isolatedInstallPerCase('@x/lib');
const { tarball, plan, expectUntouched } = install;

/**
 * A dependency of package `a` in the store, `holder`, with its own link to
 * `@x/lib` pointing at `target` (the locked copy by default).
 */
async function holder(target?: string): Promise<string> {
	const entry = join(
		install.root,
		'node_modules/.bun/holder@1.0.0/node_modules',
	);
	await write(join(entry, 'holder/package.json'), { name: 'holder' });
	const locked = join(
		install.root,
		'node_modules/.bun/@x+lib@2.0.0/node_modules/@x/lib',
	);
	const link = join(entry, '@x/lib');
	await mkdir(dirname(link), { recursive: true });
	await symlink(relative(dirname(link), target ?? locked), link);
	const from = join(install.root, 'packages/a/node_modules/holder');
	await symlink(relative(dirname(from), join(entry, 'holder')), from);
	return link;
}

describe('runOnFloor, dependencies that peer the library', () => {
	test("points a dependency's own link at the floor, and puts it back", async () => {
		const link = await holder();
		const original = await readlink(link);
		const bytes = await tarball('^1');
		const code = await runOnFloor(
			install.root,
			plan(`grep -q 1.0.0 ${link}/package.json`),
			{ download: async () => bytes, tmp: install.tmp },
		);
		expect(code).toBe(0);
		expect(await readlink(link)).toBe(original);
		await expectUntouched();
	});

	test("leaves a dependency's link to another copy alone", async () => {
		const other = join(install.root, 'node_modules/.bun/@x+lib@2.0.1/n/@x/lib');
		await write(join(other, 'package.json'), { version: '2.0.1' });
		const link = await holder(other);
		const original = await readlink(link);
		const bytes = await tarball('^1');
		const code = await runOnFloor(
			install.root,
			plan(`grep -q 2.0.1 ${link}/package.json`),
			{ download: async () => bytes, tmp: install.tmp },
		);
		expect(code).toBe(0);
		expect(await readlink(link)).toBe(original);
	});
});
