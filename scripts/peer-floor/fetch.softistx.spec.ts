import { afterEach, describe, expect, spyOn, test } from 'bun:test';
import { download } from './fetch';

const bytes = new TextEncoder().encode('tarball');
const hasher = new Bun.CryptoHasher('sha512');
hasher.update(bytes);
const integrity = `sha512-${hasher.digest('base64')}`;

describe('download from npm.softistx.com', () => {
	const saved = process.env['NPM_REGISTRY_TOKEN'];
	afterEach(() => {
		if (saved === undefined) delete process.env['NPM_REGISTRY_TOKEN'];
		else process.env['NPM_REGISTRY_TOKEN'] = saved;
	});

	test('throws without NPM_REGISTRY_TOKEN rather than asking anonymously', async () => {
		delete process.env['NPM_REGISTRY_TOKEN'];
		await expect(download('@softistx/mongo', '0.27.0')).rejects.toThrow(
			'NPM_REGISTRY_TOKEN is not set',
		);
	});

	test('sends the token to npm.softistx.com and to nowhere else', async () => {
		process.env['NPM_REGISTRY_TOKEN'] = 'tok';
		const calls: Array<[string, HeadersInit | undefined]> = [];
		const spy = spyOn(globalThis, 'fetch').mockImplementation((async (
			url: string,
			init?: RequestInit,
		) => {
			calls.push([url, init?.headers]);
			return url.startsWith('https://npm.softistx.com/@softistx')
				? Response.json({
						versions: {
							'0.27.0': {
								dist: { tarball: 'https://elsewhere.test/t.tgz', integrity },
							},
						},
					})
				: new Response(bytes);
		}) as unknown as typeof fetch);
		try {
			expect(await download('@softistx/mongo', '0.27.0')).toEqual(bytes);
		} finally {
			spy.mockRestore();
		}
		expect(calls[0]?.[0]).toBe('https://npm.softistx.com/@softistx%2Fmongo');
		expect(calls[0]?.[1]).toEqual({ authorization: 'Bearer tok' });
		expect(calls[1]?.[1]).toEqual({});
	});
});

describe('download of a version npm.softistx.com does not hold', () => {
	const saved = process.env['NPM_REGISTRY_TOKEN'];
	afterEach(() => {
		if (saved === undefined) delete process.env['NPM_REGISTRY_TOKEN'];
		else process.env['NPM_REGISTRY_TOKEN'] = saved;
	});

	test('names the package and version rather than reading undefined', async () => {
		process.env['NPM_REGISTRY_TOKEN'] = 'tok';
		const spy = spyOn(globalThis, 'fetch').mockImplementation((async () =>
			Response.json({ versions: {} })) as unknown as typeof fetch);
		try {
			await expect(download('@softistx/mongo', '9.9.9')).rejects.toThrow(
				'@softistx/mongo@9.9.9: not in the registry',
			);
		} finally {
			spy.mockRestore();
		}
	});
});
