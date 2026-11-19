import { describe, expect, test } from 'bun:test';
import { publicDns } from '../../test/issuer';
import { DEFAULT_MAX_BYTES, LARGE_MAX_BYTES } from './body-limit';
import { guardedFetch } from './guarded-fetch';
import { fake, json, ok, refusal, URL_OK } from './guarded-fetch.fixtures';

describe('guardedFetch answers', () => {
	test('refuses every 3xx', async () => {
		for (const status of [301, 302, 303, 307, 308]) {
			const { fetch } = fake(
				() =>
					new Response(null, {
						status,
						headers: { location: 'https://10.0.0.1/' },
					}),
			);
			const guarded = guardedFetch({ fetch, resolveHost: publicDns });
			expect((await refusal(guarded(URL_OK))).code).toBe('redirect');
		}
	});

	test('a 5xx with a non-JSON body is a server error, not a content-type refusal', async () => {
		for (const status of [500, 502, 503]) {
			const { fetch } = fake(
				() =>
					new Response('<html>bad gateway</html>', {
						status,
						headers: { 'content-type': 'text/html' },
					}),
			);
			const guarded = guardedFetch({ fetch, resolveHost: publicDns });
			expect((await refusal(guarded(URL_OK))).code).toBe('server-error');
		}
	});

	test('a response that arrives after the timeout has its body cancelled', async () => {
		let cancelled = false;
		const fetch = async () => {
			await new Promise((resolve) => setTimeout(resolve, 60));
			return new Response(
				new ReadableStream({
					cancel() {
						cancelled = true;
					},
				}),
				{ headers: { 'content-type': 'application/json' } },
			);
		};
		const guarded = guardedFetch({
			fetch,
			resolveHost: publicDns,
			timeout: 10,
		});
		await expect(guarded(URL_OK)).rejects.toBeDefined();
		await new Promise((resolve) => setTimeout(resolve, 120));
		expect(cancelled).toBe(true);
	});

	test('refuses a non-JSON content type or none, accepts +json', async () => {
		for (const type of [
			'text/html',
			'text/plain',
			'application/jwt',
			'application/jsonx',
		]) {
			const { fetch } = fake(ok('{}', type));
			const guarded = guardedFetch({ fetch, resolveHost: publicDns });
			expect((await refusal(guarded(URL_OK))).code).toBe('content-type');
		}
		const none = fake(
			() => new Response('{}', { headers: { 'content-type': '' } }),
		);
		expect(
			(
				await refusal(
					guardedFetch({ fetch: none.fetch, resolveHost: publicDns })(URL_OK),
				)
			).code,
		).toBe('content-type');
		for (const type of ['application/jwk-set+json', 'Application/JSON']) {
			const { fetch } = fake(ok('{}', type));
			await guardedFetch({ fetch, resolveHost: publicDns })(URL_OK);
		}
	});

	test('the cap: exact size passes, one byte over is refused, by stream', async () => {
		const exact = fake(ok('x'.repeat(100)));
		const response = await guardedFetch({
			fetch: exact.fetch,
			resolveHost: publicDns,
			maxBytes: 100,
		})(URL_OK);
		expect((await response.text()).length).toBe(100);
		const over = fake(ok('x'.repeat(101)));
		const failure = await refusal(
			guardedFetch({
				fetch: over.fetch,
				resolveHost: publicDns,
				maxBytes: 100,
			})(URL_OK),
		);
		expect(failure.code).toBe('oversize');
	});

	test('refuses by Content-Length before reading', async () => {
		let pulled = false;
		const body = new ReadableStream(
			{
				pull() {
					pulled = true;
				},
			},
			{ highWaterMark: 0 },
		);
		const { fetch } = fake(
			() =>
				new Response(body, {
					headers: { 'content-type': json, 'content-length': '101' },
				}),
		);
		const guarded = guardedFetch({
			fetch,
			resolveHost: publicDns,
			maxBytes: 100,
		});
		expect((await refusal(guarded(URL_OK))).code).toBe('oversize');
		expect(pulled).toBe(false);
	});

	test('counts a stream with no length and cancels it past the cap', async () => {
		let cancelled = false;
		const body = new ReadableStream<Uint8Array>({
			pull(controller) {
				controller.enqueue(new Uint8Array(40));
			},
			cancel() {
				cancelled = true;
			},
		});
		const { fetch } = fake(
			() => new Response(body, { headers: { 'content-type': json } }),
		);
		const guarded = guardedFetch({
			fetch,
			resolveHost: publicDns,
			maxBytes: 100,
		});
		expect((await refusal(guarded(URL_OK))).code).toBe('oversize');
		expect(cancelled).toBe(true);
	});

	test('default cap is 64 KiB; maxBytes can be chosen per URL', async () => {
		expect(DEFAULT_MAX_BYTES).toBe(65_536);
		expect(LARGE_MAX_BYTES).toBe(262_144);
		const big = 'x'.repeat(DEFAULT_MAX_BYTES + 1);
		const small = fake(ok(big));
		expect(
			(
				await refusal(
					guardedFetch({ fetch: small.fetch, resolveHost: publicDns })(URL_OK),
				)
			).code,
		).toBe('oversize');
		const per = guardedFetch({
			fetch: fake(ok(big)).fetch,
			resolveHost: publicDns,
			maxBytes: (url) =>
				url.pathname === '/jwks' ? LARGE_MAX_BYTES : DEFAULT_MAX_BYTES,
		});
		expect((await per('https://idp.acme.test/jwks')).status).toBe(200);
		expect((await refusal(per('https://idp.acme.test/token'))).code).toBe(
			'oversize',
		);
	});

	test('keeps status and headers, drops the stale length', async () => {
		const { fetch } = fake(
			() =>
				new Response('{"e":1}', {
					status: 400,
					headers: {
						'content-type': json,
						'content-length': '7',
						'www-authenticate': 'DPoP',
					},
				}),
		);
		const response = await guardedFetch({ fetch, resolveHost: publicDns })(
			URL_OK,
		);
		expect(response.status).toBe(400);
		expect(response.headers.get('www-authenticate')).toBe('DPoP');
		expect(response.headers.get('content-length')).toBeNull();
	});
});
