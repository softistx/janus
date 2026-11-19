import { describe, expect, test } from 'bun:test';
import { guardedFetch } from './guarded-fetch';
import { ok, refusal, URL_OK } from './guarded-fetch.fixtures';

describe('guardedFetch and DNS rebinding', () => {
	test('resolves the host once and connects to the addresses that passed the check', async () => {
		// A rebinding DNS server: public to the first question, loopback to every later one.
		let questions = 0;
		const rebinding = async () =>
			questions++ === 0
				? ['203.0.113.7', '2001:4860:4860::8888']
				: ['127.0.0.1'];
		const pinnedTo: Array<readonly string[] | undefined> = [];
		const guarded = guardedFetch({
			resolveHost: rebinding,
			timeout: 2_000,
			connect: (addresses) => {
				pinnedTo.push(addresses);
				return async () => ok()();
			},
		});
		const response = await guarded(URL_OK);
		expect(await response.json()).toEqual({ a: 1 });
		expect(questions).toBe(1);
		expect(pinnedTo).toEqual([['203.0.113.7', '2001:4860:4860::8888']]);
	});

	test('a refused answer never reaches the transport', async () => {
		const pinnedTo: unknown[] = [];
		const guarded = guardedFetch({
			resolveHost: async () => ['8.8.8.8', '10.0.0.1'],
			connect: (addresses) => {
				pinnedTo.push(addresses);
				return async () => ok()();
			},
		});
		expect((await refusal(guarded(URL_OK))).code).toBe('address');
		expect(pinnedTo).toHaveLength(0);
	});

	test('an IP literal has nothing to resolve and nothing to pin', async () => {
		const pinnedTo: unknown[] = [];
		let questions = 0;
		const guarded = guardedFetch({
			resolveHost: async () => {
				questions++;
				return ['8.8.8.8'];
			},
			connect: (addresses) => {
				pinnedTo.push(addresses);
				return async () => ok()();
			},
		});
		await guarded('https://8.8.4.4/token');
		expect(questions).toBe(0);
		expect(pinnedTo).toEqual([undefined]);
	});

	test('an injected fetch is called as before, and resolves the host itself', async () => {
		const pinnedTo: unknown[] = [];
		const inputs: unknown[] = [];
		const guarded = guardedFetch({
			resolveHost: async () => ['8.8.8.8'],
			fetch: async (input) => {
				inputs.push(input);
				return ok()();
			},
			connect: (addresses) => {
				pinnedTo.push(addresses);
				return async () => ok()();
			},
		});
		await guarded(URL_OK);
		expect(inputs).toEqual([URL_OK]);
		expect(pinnedTo).toHaveLength(0);
	});
});
