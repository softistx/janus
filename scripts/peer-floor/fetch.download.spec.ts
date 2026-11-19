import { describe, expect, spyOn, test } from 'bun:test';
import { download } from './fetch';

const bytes = new TextEncoder().encode('tarball');
const hasher = new Bun.CryptoHasher('sha512');
hasher.update(bytes);
const integrity = `sha512-${hasher.digest('base64')}`;

describe('download', () => {
	test('reads a @softistx package from npmjs, with no token', async () => {
		const calls: string[] = [];
		const spy = spyOn(globalThis, 'fetch').mockImplementation((async (
			url: string,
		) => {
			calls.push(url);
			return url.endsWith('.tgz')
				? new Response(bytes)
				: Response.json({
						dist: {
							tarball:
								'https://registry.npmjs.org/@softistx/mongo/-/mongo-0.27.0.tgz',
							integrity,
						},
					});
		}) as unknown as typeof fetch);
		try {
			expect(await download('@softistx/mongo', '0.27.0')).toEqual(bytes);
		} finally {
			spy.mockRestore();
		}
		expect(calls[0]).toBe('https://registry.npmjs.org/@softistx/mongo/0.27.0');
	});

	test('names the package and version rather than reading undefined', async () => {
		const spy = spyOn(globalThis, 'fetch').mockImplementation((async () =>
			Response.json({})) as unknown as typeof fetch);
		try {
			await expect(download('@softistx/mongo', '9.9.9')).rejects.toThrow(
				'@softistx/mongo@9.9.9: not in the registry',
			);
		} finally {
			spy.mockRestore();
		}
	});
});
