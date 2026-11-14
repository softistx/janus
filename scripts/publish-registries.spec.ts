import { describe, expect, test } from 'bun:test';
import { mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
	isPublished,
	REGISTRIES,
	registriesMissing,
	withPublishRegistry,
} from './publish-registries';

const [primary, github] = REGISTRIES;
if (!primary || !github) throw new Error('two registries expected');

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

// biome-ignore lint/style/useNamingConvention: environment variable names
const BOTH = { NPM_REGISTRY_PUBLISH_TOKEN: 'a', GITHUB_TOKEN: 'b' };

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
			// biome-ignore lint/style/useNamingConvention: environment variable names
			withTokens({ NPM_REGISTRY_PUBLISH_TOKEN: undefined }, () =>
				isPublished(primary, '@softistx/janus', '1.0.0', answer(200)),
			),
		).rejects.toThrow('NPM_REGISTRY_PUBLISH_TOKEN is unset');
		await expect(
			// biome-ignore lint/style/useNamingConvention: environment variable names
			withTokens({ GITHUB_TOKEN: undefined }, () =>
				isPublished(github, '@softistx/janus', '1.0.0', answer(200)),
			),
		).rejects.toThrow('GITHUB_TOKEN is unset');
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

describe('withPublishRegistry', () => {
	async function manifestDir(): Promise<string> {
		const dir = await mkdtemp(join(tmpdir(), 'janus-manifest-'));
		await writeFile(
			join(dir, 'package.json'),
			`${JSON.stringify({ name: '@softistx/x', publishConfig: { registry: primary?.url, access: 'restricted' } }, null, '\t')}\n`,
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
		await withPublishRegistry(dir, github?.url ?? '', async () => 1);
		expect(await read(dir)).toBe(before);
	});

	test('restores the manifest after an error', async () => {
		const dir = await manifestDir();
		const before = await read(dir);
		await expect(
			withPublishRegistry(dir, github?.url ?? '', async () => {
				throw new Error('publish failed');
			}),
		).rejects.toThrow('publish failed');
		expect(await read(dir)).toBe(before);
	});
});
