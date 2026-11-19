import { describe, expect, spyOn, test } from 'bun:test';
import { onRegistry } from './registry';

describe('onRegistry', () => {
	test('asks npmjs, without a token, for every scope', async () => {
		const spy = spyOn(globalThis, 'fetch').mockImplementation(
			(async () => new Response(null)) as unknown as typeof fetch,
		);
		try {
			expect(await onRegistry('@softistx/mongo')).toBe(true);
			expect(await onRegistry('@nxgt/i18n-vue')).toBe(true);
			expect(spy.mock.calls[0]).toEqual([
				'https://registry.npmjs.org/@softistx%2Fmongo',
				{ method: 'HEAD' },
			]);
			expect(spy.mock.calls[1]?.[0]).toBe(
				'https://registry.npmjs.org/@nxgt%2Fi18n-vue',
			);
		} finally {
			spy.mockRestore();
		}
	});

	test('answers no when the registry cannot be reached', async () => {
		const spy = spyOn(globalThis, 'fetch').mockImplementation((async () => {
			throw new Error('offline');
		}) as unknown as typeof fetch);
		try {
			expect(await onRegistry('@softistx/mongo')).toBe(false);
		} finally {
			spy.mockRestore();
		}
	});
});
