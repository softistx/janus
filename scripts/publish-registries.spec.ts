import { afterAll, describe, expect, test } from 'bun:test';
import { existsSync, statSync } from 'node:fs';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
	cleanupOnSignal,
	isPublished,
	publishTo,
	REGISTRIES,
	registriesMissing,
	withPublishRegistry,
} from './publish-registries';

const [primaryOrNone, githubOrNone] = REGISTRIES;
if (!primaryOrNone || !githubOrNone) throw new Error('two registries expected');
const primary = primaryOrNone;
const github = githubOrNone;

describe('REGISTRIES', () => {
	test('npm.softistx.com is the primary, GitHub Packages the second', () => {
		expect(REGISTRIES.map((r) => [r.url, r.tokenEnv])).toEqual([
			['https://npm.softistx.com/', 'NPM_REGISTRY_PUBLISH_TOKEN'],
			['https://npm.pkg.github.com/', 'GITHUB_TOKEN'],
		]);
	});
});

async function withTokens<T>(
	tokens: Record<string, string | undefined>,
	run: () => Promise<T>,
): Promise<T> {
	const before = Object.fromEntries(
		Object.keys(tokens).map((k) => [k, process.env[k]]),
	);
	for (const [k, v] of Object.entries(tokens)) {
		if (v === undefined) delete process.env[k];
		else process.env[k] = v;
	}
	try {
		return await run();
	} finally {
		for (const [k, v] of Object.entries(before)) {
			if (v === undefined) delete process.env[k];
			else process.env[k] = v;
		}
	}
}

const BOTH = { [primary.tokenEnv]: 'a', [github.tokenEnv]: 'b' };

/** A fetch that answers per host: `status` or a packument holding `versions`. */
function registries(byHost: Record<string, number | string[]>): typeof fetch {
	return (async (input: RequestInfo | URL) => {
		const host = new URL(String(input)).host;
		const answer = byHost[host];
		if (answer === undefined) return new Response('{}', { status: 500 });
		if (typeof answer === 'number')
			return new Response('{}', { status: answer });
		return new Response(
			JSON.stringify({
				versions: Object.fromEntries(answer.map((v) => [v, {}])),
			}),
		);
	}) as unknown as typeof fetch;
}

describe('isPublished', () => {
	const answer = (status: number, body: unknown = {}) =>
		(async () =>
			new Response(JSON.stringify(body), {
				status,
			})) as unknown as typeof fetch;

	test('fails fast when the registry token is unset, naming it', async () => {
		await expect(
			withTokens({ [primary.tokenEnv]: undefined }, () =>
				isPublished(primary, '@softistx/janus', '1.0.0', answer(200)),
			),
		).rejects.toThrow(`${primary.tokenEnv} is unset`);
		await expect(
			withTokens({ [github.tokenEnv]: undefined }, () =>
				isPublished(github, '@softistx/janus', '1.0.0', answer(200)),
			),
		).rejects.toThrow(`${github.tokenEnv} is unset`);
	});

	test('a 404 means never published', async () => {
		expect(
			await withTokens(BOTH, () =>
				isPublished(primary, '@softistx/janus', '1.0.0', answer(404)),
			),
		).toBe(false);
	});

	test('a 401 or 403 throws instead of answering no, naming the registry', async () => {
		for (const status of [401, 403]) {
			await expect(
				withTokens(BOTH, () =>
					isPublished(primary, '@softistx/janus', '1.0.0', answer(status)),
				),
			).rejects.toThrow(`npm.softistx.com answered ${status}`);
		}
	});

	test('a 200 looks the version up', async () => {
		const doc = { versions: { '1.0.0': {} } };
		const ask = (v: string) =>
			withTokens(BOTH, () =>
				isPublished(github, '@softistx/janus', v, answer(200, doc)),
			);
		expect(await ask('1.0.0')).toBe(true);
		expect(await ask('1.0.1')).toBe(false);
	});

	test('a registry that does not answer throws, naming it', async () => {
		const down = (async () => {
			throw new Error('connection refused');
		}) as unknown as typeof fetch;
		await expect(
			withTokens(BOTH, () =>
				isPublished(primary, '@softistx/janus', '1.0.0', down),
			),
		).rejects.toThrow('npm.softistx.com did not answer (connection refused)');
	});

	test('a 5xx throws instead of answering no', async () => {
		for (const status of [500, 502, 503]) {
			await expect(
				withTokens(BOTH, () =>
					isPublished(primary, '@softistx/janus', '1.0.0', answer(status)),
				),
			).rejects.toThrow(`answered ${status}`);
		}
	});

	test('a 200 that is not a package document throws', async () => {
		const html = (async () =>
			new Response('<html>login</html>')) as unknown as typeof fetch;
		const noVersions = answer(200, { name: '@softistx/janus' });
		for (const fetcher of [html, noVersions, answer(200, { versions: 3 })]) {
			await expect(
				withTokens(BOTH, () =>
					isPublished(primary, '@softistx/janus', '1.0.0', fetcher),
				),
			).rejects.toThrow('npm.softistx.com answered an unreadable document');
		}
	});

	test('asks the registry its own url, with its own token', async () => {
		const calls: [string, string | null][] = [];
		const spy = (async (input: RequestInfo | URL, init?: RequestInit) => {
			calls.push([
				String(input),
				new Headers(init?.headers).get('authorization'),
			]);
			return new Response('{}', { status: 404 });
		}) as unknown as typeof fetch;
		await withTokens(BOTH, async () => {
			await isPublished(primary, '@softistx/janus', '1.0.0', spy);
			await isPublished(github, '@softistx/janus', '1.0.0', spy);
		});
		expect(calls).toEqual([
			['https://npm.softistx.com/@softistx%2Fjanus', 'Bearer a'],
			['https://npm.pkg.github.com/@softistx%2Fjanus', 'Bearer b'],
		]);
	});
});

describe('registriesMissing', () => {
	const missing = (byHost: Record<string, number | string[]>) =>
		withTokens(BOTH, async () =>
			(
				await registriesMissing('@softistx/janus', '1.0.0', registries(byHost))
			).map((r) => r.label),
		);

	test('on neither: both are published to, npm.softistx.com first', async () => {
		expect(
			await missing({ 'npm.softistx.com': 404, 'npm.pkg.github.com': 404 }),
		).toEqual(['npm.softistx.com', 'GitHub Packages']);
	});

	test('on npm.softistx.com only: GitHub Packages alone is published to', async () => {
		expect(
			await missing({
				'npm.softistx.com': ['1.0.0'],
				'npm.pkg.github.com': ['0.9.0'],
			}),
		).toEqual(['GitHub Packages']);
	});

	test('on GitHub Packages only: npm.softistx.com alone is published to', async () => {
		expect(
			await missing({
				'npm.softistx.com': 404,
				'npm.pkg.github.com': ['1.0.0'],
			}),
		).toEqual(['npm.softistx.com']);
	});

	test('on both: nothing is published', async () => {
		expect(
			await missing({
				'npm.softistx.com': ['1.0.0'],
				'npm.pkg.github.com': ['1.0.0', '1.1.0'],
			}),
		).toEqual([]);
	});

	test('an unreadable registry throws rather than guessing', async () => {
		await expect(
			missing({ 'npm.softistx.com': ['1.0.0'], 'npm.pkg.github.com': 403 }),
		).rejects.toThrow('GitHub Packages answered 403');
	});
});

const dirs: string[] = [];
afterAll(() =>
	Promise.all(dirs.map((dir) => rm(dir, { recursive: true, force: true }))),
);

describe('withPublishRegistry', () => {
	async function manifestDir(): Promise<string> {
		const dir = await mkdtemp(join(tmpdir(), 'janus-manifest-'));
		dirs.push(dir);
		await writeFile(
			join(dir, 'package.json'),
			`${JSON.stringify({ name: '@softistx/x', publishConfig: { registry: primary.url, access: 'restricted' } }, null, '\t')}\n`,
		);
		return dir;
	}
	const read = (dir: string) => readFile(join(dir, 'package.json'), 'utf8');
	const publishConfigOf = async (dir: string) =>
		(JSON.parse(await read(dir)) as { publishConfig: unknown }).publishConfig;

	test('points publishConfig.registry at each target, keeping the rest', async () => {
		const dir = await manifestDir();
		for (const target of REGISTRIES) {
			const seen = await withPublishRegistry(dir, target.url, () =>
				publishConfigOf(dir),
			);
			expect(seen).toEqual({ registry: target.url, access: 'restricted' });
		}
	});

	test('restores the manifest byte for byte after a success', async () => {
		const dir = await manifestDir();
		const before = await read(dir);
		await withPublishRegistry(dir, github.url, async () => 1);
		expect(await read(dir)).toBe(before);
	});

	test('restores the manifest after an error', async () => {
		const dir = await manifestDir();
		const before = await read(dir);
		await expect(
			withPublishRegistry(dir, github.url, async () => {
				throw new Error('publish failed');
			}),
		).rejects.toThrow('publish failed');
		expect(await read(dir)).toBe(before);
	});
});

describe('an interrupt', () => {
	/** Emits `signal` with `process.exit` recorded instead of leaving. */
	function interrupt(signal: 'SIGINT' | 'SIGTERM'): number | undefined {
		const realExit = process.exit;
		let code: number | undefined;
		process.exit = ((c?: number) => {
			code = c;
		}) as typeof process.exit;
		try {
			process.emit(signal);
		} finally {
			process.exit = realExit;
		}
		return code;
	}

	test('puts the manifest back synchronously and exits 128 + the signal', async () => {
		for (const [signal, expected] of [
			['SIGINT', 130],
			['SIGTERM', 143],
		] as const) {
			const dir = await mkdtemp(join(tmpdir(), 'janus-manifest-'));
			dirs.push(dir);
			const path = join(dir, 'package.json');
			const original = `${JSON.stringify({ name: '@softistx/x', publishConfig: { registry: primary.url } }, null, '\t')}\n`;
			await writeFile(path, original);
			let release = () => {};
			const held = new Promise<void>((resolve) => {
				release = resolve;
			});
			let during = '';
			const running = withPublishRegistry(dir, github.url, async () => {
				during = await readFile(path, 'utf8');
				await held;
			});
			await Bun.sleep(20);
			expect(during).not.toBe(original);
			expect(interrupt(signal)).toBe(expected);
			expect(await readFile(path, 'utf8')).toBe(original);
			release();
			await running;
		}
	});

	test('removes its listeners with the last cleanup', () => {
		const before = process.listenerCount('SIGTERM');
		const first = cleanupOnSignal(() => {});
		const second = cleanupOnSignal(() => {});
		expect(process.listenerCount('SIGTERM')).toBe(before + 1);
		first();
		expect(process.listenerCount('SIGTERM')).toBe(before + 1);
		second();
		expect(process.listenerCount('SIGTERM')).toBe(before);
	});
});

describe('publishTo', () => {
	type Seen = {
		config: string;
		mode: number;
		path: string;
		command: string[];
	};

	/** A `bun publish` that records the throwaway bunfig it was pointed at. */
	function recorder(exitCode: number, crash = false) {
		const seen: Seen[] = [];
		const run = async (command: string[]) => {
			const path = (command.find((c) => c.startsWith('--config=')) ?? '').slice(
				'--config='.length,
			);
			seen.push({
				config: await readFile(path, 'utf8'),
				mode: statSync(path).mode & 0o777,
				path,
				command,
			});
			if (crash) throw new Error('spawn failed');
			return { exitCode, output: 'out' };
		};
		return { seen, run };
	}

	async function packageDir(): Promise<string> {
		const dir = await mkdtemp(join(tmpdir(), 'janus-manifest-'));
		dirs.push(dir);
		await writeFile(
			join(dir, 'package.json'),
			JSON.stringify({ name: '@softistx/x' }),
		);
		return dir;
	}

	test('writes a 0600 bunfig that names the token variable, never the value', async () => {
		const dir = await packageDir();
		const { seen, run } = recorder(0);
		const result = await withTokens(BOTH, () =>
			publishTo(primary, dir, false, run),
		);
		expect(result).toEqual({ ok: true, output: 'out' });
		const [call] = seen;
		expect(call?.mode).toBe(0o600);
		expect(call?.config).toContain(`token = "$${primary.tokenEnv}"`);
		expect(call?.config).not.toContain('"a"');
		expect(call?.command).toContain(`--registry=${primary.url}`);
		expect(call?.command).not.toContain('--dry-run');
	});

	test('removes the bunfig after a success, a refusal and a crash', async () => {
		const dir = await packageDir();
		for (const [exitCode, crash] of [
			[0, false],
			[1, false],
			[0, true],
		] as const) {
			const { seen, run } = recorder(exitCode, crash);
			const outcome = withTokens(BOTH, () =>
				publishTo(github, dir, false, run),
			);
			if (crash) await expect(outcome).rejects.toThrow('spawn failed');
			else expect((await outcome).ok).toBe(exitCode === 0);
			expect(existsSync(seen[0]?.path ?? '')).toBe(false);
		}
	});

	test('adds --dry-run on request', async () => {
		const dir = await packageDir();
		const { seen, run } = recorder(0);
		await withTokens(BOTH, () => publishTo(primary, dir, true, run));
		expect(seen[0]?.command).toContain('--dry-run');
	});
});
