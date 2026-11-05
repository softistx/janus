import { describe, expect, test } from 'bun:test';
import { fetcher } from './transport';

describe('fetcher', () => {
	test('a caller passing signal: undefined still gets a timeout', async () => {
		let seen: AbortSignal | null | undefined;
		const call = fetcher(async (_input, init) => {
			seen = init?.signal;
			return new Response('ok');
		}, 20);

		await call('https://idp.example.test/me', {
			signal: undefined,
		} as unknown as RequestInit);

		expect(seen).toBeInstanceOf(AbortSignal);
		expect(seen?.aborted).toBe(false);
		await Bun.sleep(60);
		expect(seen?.aborted).toBe(true);
	});

	test('a signal the caller passes is kept', async () => {
		const own = new AbortController().signal;
		let seen: AbortSignal | null | undefined;
		const call = fetcher(async (_input, init) => {
			seen = init?.signal;
			return new Response('ok');
		}, 20);

		await call('https://idp.example.test/me', { signal: own });

		expect(seen).toBe(own);
	});
});
