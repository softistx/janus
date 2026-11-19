import { describe, expect, test } from 'bun:test';
import { publicDns } from '../../test/issuer';
import { inStep } from '../failure';
import { GuardError } from '../guard-error';
import { guardedFetch } from './guarded-fetch';
import { fake, json, ok, refusal, URL_OK } from './guarded-fetch.fixtures';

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
	test('every refusal leaves inStep as refused, a timeout as unreachable, with no URL or secret', async () => {
		const hang = (async (_i: unknown, init?: RequestInit) =>
			new Promise((_r, reject) => {
				init?.signal?.addEventListener('abort', () =>
					reject(init.signal?.reason),
				);
			})) as unknown as typeof fetch;
		const cases: Array<[string, ReturnType<typeof guardedFetch>]> = [
			[
				'refused',
				guardedFetch({
					fetch: fake(ok()).fetch,
					resolveHost: async () => ['10.0.0.1'],
				}),
			],
			[
				'refused',
				guardedFetch({
					fetch: fake(() => new Response(null, { status: 302 })).fetch,
					resolveHost: publicDns,
				}),
			],
			[
				'refused',
				guardedFetch({
					fetch: fake(ok('{}', 'text/html')).fetch,
					resolveHost: publicDns,
				}),
			],
			[
				'refused',
				guardedFetch({
					fetch: fake(ok('x'.repeat(50))).fetch,
					resolveHost: publicDns,
					maxBytes: 10,
				}),
			],
			[
				'unreachable',
				guardedFetch({ fetch: hang, resolveHost: publicDns, timeout: 20 }),
			],
		];
		for (const [reason, guarded] of cases) {
			const failure = await inStep('token', () => guarded(URL_OK)).catch(
				(error: unknown) => error,
			);
			const error = failure as Error & { reason?: string };
			expect(error.name).toBe('SocialError');
			expect(error.reason).toBe(reason);
			expect(error.message).not.toContain('SECRET-CODE');
			expect(error.message).not.toContain('idp.acme.test');
			expect(error.message).not.toContain('?');
		}
	});
});

describe('every GuardError code through the failure mapping', () => {
	const codes = [
		'url',
		'address',
		'dns',
		'redirect',
		'content-type',
		'oversize',
	] as const;
	for (const code of codes) {
		test(`${code} is ${code === 'dns' ? 'unreachable' : 'refused'}`, async () => {
			const failure = (await inStep('token', () => {
				throw new GuardError(code);
			}).catch((error: unknown) => error)) as Error & {
				reason?: string;
				cause?: { code?: string };
			};
			expect(failure.reason).toBe(code === 'dns' ? 'unreachable' : 'refused');
			expect(failure.cause?.code).toBe(code);
		});
	}
});

describe('guardedFetch signals and stubs', () => {
	test('an opaque redirect is refused as a redirect', async () => {
		const response = new Response('{}', { headers: { 'content-type': json } });
		Object.defineProperty(response, 'type', { value: 'opaqueredirect' });
		const { fetch } = fake(() => response);
		const failure = await refusal(
			guardedFetch({ fetch, resolveHost: publicDns })(URL_OK),
		);
		expect(failure.code).toBe('redirect');
	});

	test('a fetch that ignores its signal still ends at the timeout', async () => {
		const never = (() =>
			new Promise(() => undefined)) as unknown as typeof fetch;
		const failure = await guardedFetch({
			fetch: never,
			resolveHost: publicDns,
			timeout: 20,
		})(URL_OK).then(
			() => undefined,
			(error: unknown) => error,
		);
		expect((failure as DOMException).name).toBe('TimeoutError');
	});

	test("a Request's own signal aborts too", async () => {
		const controller = new AbortController();
		const never = (() =>
			new Promise(() => undefined)) as unknown as typeof fetch;
		const guarded = guardedFetch({
			fetch: never,
			resolveHost: publicDns,
			timeout: 5_000,
		});
		const pending = guarded(
			new Request(URL_OK, { signal: controller.signal }),
		).then(
			() => undefined,
			(error: unknown) => error,
		);
		setTimeout(
			() => controller.abort(new DOMException('stop', 'AbortError')),
			10,
		);
		expect(((await pending) as DOMException).name).toBe('AbortError');
	});
});
