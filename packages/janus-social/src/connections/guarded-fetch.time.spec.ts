import { describe, expect, test } from 'bun:test';
import { inStep } from '../failure';
import { guardedFetch } from './guarded-fetch';
import { fake, json, ok, publicDns, URL_OK } from './guarded-fetch.fixtures';

describe('guardedFetch time', () => {
	const hang = (async (_input: unknown, init?: RequestInit) =>
		new Promise((_resolve, reject) => {
			init?.signal?.addEventListener('abort', () =>
				reject(init.signal?.reason),
			);
		})) as unknown as typeof fetch;

	test('times out', async () => {
		const guarded = guardedFetch({
			fetch: hang,
			resolveHost: publicDns,
			timeout: 20,
		});
		const failure = await guarded(URL_OK).then(
			() => undefined,
			(error: unknown) => error,
		);
		expect((failure as DOMException).name).toBe('TimeoutError');
	});

	test('the caller signal aborts too', async () => {
		const controller = new AbortController();
		const guarded = guardedFetch({
			fetch: hang,
			resolveHost: publicDns,
			timeout: 5_000,
		});
		const pending = guarded(URL_OK, { signal: controller.signal }).then(
			() => undefined,
			(error: unknown) => error,
		);
		controller.abort(new DOMException('stop', 'AbortError'));
		expect(((await pending) as DOMException).name).toBe('AbortError');
	});

	test('times out while the body stalls', async () => {
		const body = new ReadableStream<Uint8Array>({
			pull: () => new Promise(() => undefined),
		});
		const { fetch } = fake(
			() => new Response(body, { headers: { 'content-type': json } }),
		);
		const guarded = guardedFetch({
			fetch,
			resolveHost: publicDns,
			timeout: 20,
		});
		const failure = await Promise.race([
			guarded(URL_OK).then(
				() => undefined,
				(error: unknown) => error,
			),
			new Promise((resolve) => setTimeout(() => resolve('hung'), 1_000)),
		]);
		expect(failure).not.toBe('hung');
	});
});

describe('failure mapping and messages', () => {
	test('every refusal and a timeout leave inStep as unreachable, with no URL or secret', async () => {
		const hang = (async (_i: unknown, init?: RequestInit) =>
			new Promise((_r, reject) => {
				init?.signal?.addEventListener('abort', () =>
					reject(init.signal?.reason),
				);
			})) as unknown as typeof fetch;
		const cases: Array<ReturnType<typeof guardedFetch>> = [
			guardedFetch({
				fetch: fake(ok()).fetch,
				resolveHost: async () => ['10.0.0.1'],
			}),
			guardedFetch({
				fetch: fake(() => new Response(null, { status: 302 })).fetch,
				resolveHost: publicDns,
			}),
			guardedFetch({
				fetch: fake(ok('{}', 'text/html')).fetch,
				resolveHost: publicDns,
			}),
			guardedFetch({
				fetch: fake(ok('x'.repeat(50))).fetch,
				resolveHost: publicDns,
				maxBytes: 10,
			}),
			guardedFetch({ fetch: hang, resolveHost: publicDns, timeout: 20 }),
		];
		for (const guarded of cases) {
			const failure = await inStep('token', () => guarded(URL_OK)).catch(
				(error: unknown) => error,
			);
			const error = failure as Error & { reason?: string };
			expect(error.name).toBe('SocialError');
			expect(error.reason).toBe('unreachable');
			expect(error.message).not.toContain('SECRET-CODE');
			expect(error.message).not.toContain('idp.acme.test');
			expect(error.message).not.toContain('?');
		}
	});
});
