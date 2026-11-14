import { describe, expect, test } from 'bun:test';
import {
	isPublished,
	REGISTRIES,
	registriesMissing,
} from './publish-registries';
import {
	BOTH,
	github,
	primary,
	registries,
	withTokens,
} from './publish-registries.fixtures';

describe('REGISTRIES', () => {
	test('npm.softistx.com is the primary, GitHub Packages the second', () => {
		expect(REGISTRIES.map((r) => [r.url, r.tokenEnv])).toEqual([
			['https://npm.softistx.com/', 'NPM_REGISTRY_PUBLISH_TOKEN'],
			['https://npm.pkg.github.com/', 'GITHUB_TOKEN'],
		]);
	});
});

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
