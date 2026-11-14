import { afterEach, describe, expect, spyOn, test } from 'bun:test';
import { onRegistry } from './registry';

describe('onRegistry', () => {
	const saved = process.env['NPM_REGISTRY_TOKEN'];
	afterEach(() => {
		if (saved === undefined) delete process.env['NPM_REGISTRY_TOKEN'];
		else process.env['NPM_REGISTRY_TOKEN'] = saved;
	});

	test('throws for a @softistx package when NPM_REGISTRY_TOKEN is not set', async () => {
		delete process.env['NPM_REGISTRY_TOKEN'];
		await expect(onRegistry('@softistx/mongo')).rejects.toThrow(
			'NPM_REGISTRY_TOKEN is not set',
		);
	});

	test('asks npm.softistx.com with the token for @softistx, npm for the rest', async () => {
		process.env['NPM_REGISTRY_TOKEN'] = 'tok';
		const spy = spyOn(globalThis, 'fetch').mockImplementation(
			(async () => new Response(null)) as unknown as typeof fetch,
		);
		try {
			expect(await onRegistry('@softistx/mongo')).toBe(true);
			expect(await onRegistry('@nxgt/i18n-vue')).toBe(true);
			expect(spy.mock.calls[0]).toEqual([
				'https://npm.softistx.com/@softistx%2Fmongo',
				{ method: 'HEAD', headers: { authorization: 'Bearer tok' } },
			]);
			expect(spy.mock.calls[1]?.[0]).toBe(
				'https://registry.npmjs.org/@nxgt%2Fi18n-vue',
			);
		} finally {
			spy.mockRestore();
		}
	});
});
