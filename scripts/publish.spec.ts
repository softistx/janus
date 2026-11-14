import { afterAll, describe, expect, test } from 'bun:test';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
	appendChangesetsOutput,
	changesetsGitTagEvent,
	inDependencyOrder,
	type Pkg,
	type PublishDeps,
	publishPackage,
	readPackages,
} from './publish';
import type { Registry } from './publish-registries';

describe('changesets/action@v2 output', () => {
	const dirs: string[] = [];
	afterAll(() =>
		Promise.all(dirs.map((dir) => rm(dir, { recursive: true, force: true }))),
	);

	test('emits one NDJSON git-tag event per line', () => {
		const line = changesetsGitTagEvent('@nxgt/shared', '@nxgt/shared@1.2.3');
		expect(line.endsWith('\n')).toBe(true);
		expect(JSON.parse(line)).toEqual({
			type: 'git-tag',
			tag: '@nxgt/shared@1.2.3',
			packageName: '@nxgt/shared',
		});
	});

	test('appends events so a second publish does not clobber the first', async () => {
		const dir = await mkdtemp(join(tmpdir(), 'changesets-output-'));
		dirs.push(dir);
		const path = join(dir, 'output.ndjson');
		await appendChangesetsOutput(path, '@nxgt/i18n', '@nxgt/i18n@1.0.3');
		await appendChangesetsOutput(path, '@nxgt/shared', '@nxgt/shared@1.0.4');
		const raw = await readFile(path, 'utf8');
		const events = raw
			.trim()
			.split('\n')
			.map((line) => JSON.parse(line));
		expect(events).toEqual([
			{
				type: 'git-tag',
				tag: '@nxgt/i18n@1.0.3',
				packageName: '@nxgt/i18n',
			},
			{
				type: 'git-tag',
				tag: '@nxgt/shared@1.0.4',
				packageName: '@nxgt/shared',
			},
		]);
	});
});

describe('inDependencyOrder', () => {
	const pkg = (name: string, deps: string[] = []): Pkg => ({
		name,
		version: '1.0.0',
		dir: `/packages/${name}`,
		deps: new Set(deps),
	});

	test('publishes a dependency before the package that needs it', () => {
		const order = inDependencyOrder([
			pkg('@nxgt/app', ['@nxgt/core']),
			pkg('@nxgt/core'),
			pkg('@nxgt/plugin', ['@nxgt/app']),
		]);
		expect(order.map((p) => p.name)).toEqual([
			'@nxgt/core',
			'@nxgt/app',
			'@nxgt/plugin',
		]);
	});

	test('a dependency outside the workspace waits for nothing', () => {
		const order = inDependencyOrder([pkg('@nxgt/one', ['@nxgt/elsewhere'])]);
		expect(order.map((p) => p.name)).toEqual(['@nxgt/one']);
	});

	test('names the packages in a cycle rather than looping', () => {
		expect(() =>
			inDependencyOrder([
				pkg('@nxgt/a', ['@nxgt/b']),
				pkg('@nxgt/b', ['@nxgt/a']),
			]),
		).toThrow('dependency cycle between: @nxgt/a, @nxgt/b');
	});
});

describe('readPackages', () => {
	const dirs: string[] = [];
	afterAll(() =>
		Promise.all(dirs.map((dir) => rm(dir, { recursive: true, force: true }))),
	);

	test('skips a private package: nothing publishes until v0.1, and the flag is how', async () => {
		const root = await mkdtemp(join(tmpdir(), 'janus-publish-'));
		dirs.push(root);
		const manifest = (dir: string, body: Record<string, unknown>) =>
			Bun.write(
				join(root, 'packages', dir, 'package.json'),
				JSON.stringify(body),
			);
		await manifest('janus', {
			name: '@softistx/janus',
			version: '0.0.0',
			private: true,
		});
		await manifest('janus-mongo', {
			name: '@softistx/janus-mongo',
			version: '0.1.0',
			peerDependencies: { '@softistx/janus': '^0.1.0', mongodb: '>=7' },
		});

		const pkgs = await readPackages(root);

		expect(pkgs.map((p) => p.name)).toEqual(['@softistx/janus-mongo']);
		expect([...(pkgs[0]?.deps ?? [])]).toEqual(['@softistx/janus']);
	});
});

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
	function setup(missing: Registry[], refusing: Registry[] = []) {
		const published: string[] = [];
		const errors: string[] = [];
		const deps: PublishDeps = {
			registries: [primary, second],
			registriesMissing: async () => missing,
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
