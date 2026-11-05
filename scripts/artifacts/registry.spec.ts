import { afterEach, describe, expect, spyOn, test } from 'bun:test';
import { onRegistry } from './registry';

describe('onRegistry', () => {
	const saved = process.env['GITHUB_TOKEN'];
	afterEach(() => {
		if (saved === undefined) delete process.env['GITHUB_TOKEN'];
		else process.env['GITHUB_TOKEN'] = saved;
	});

	test('throws for a @softistx package when GITHUB_TOKEN is not set', async () => {
		delete process.env['GITHUB_TOKEN'];
		await expect(onRegistry('@softistx/mongo')).rejects.toThrow(
			'GITHUB_TOKEN is not set',
		);
	});

	test('asks GitHub Packages with the token for @softistx, npm for the rest', async () => {
		process.env['GITHUB_TOKEN'] = 'tok';
		const spy = spyOn(globalThis, 'fetch').mockImplementation(
			(async () => new Response(null)) as unknown as typeof fetch,
		);
		try {
			expect(await onRegistry('@softistx/mongo')).toBe(true);
			expect(await onRegistry('@nxgt/mail-smtp')).toBe(true);
			expect(spy.mock.calls[0]).toEqual([
				'https://npm.pkg.github.com/@softistx%2Fmongo',
				{ method: 'HEAD', headers: { authorization: 'Bearer tok' } },
			]);
			expect(spy.mock.calls[1]?.[0]).toBe(
				'https://registry.npmjs.org/@nxgt%2Fmail-smtp',
			);
		} finally {
			spy.mockRestore();
		}
	});
});
