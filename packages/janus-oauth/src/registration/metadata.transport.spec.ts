import { describe, expect, it } from 'bun:test';
import {
	clientId,
	document,
	fetcher,
	json,
	now,
	reason,
} from './metadata.fixtures';

describe('the metadata document fetcher', () => {
	describe('redirects', () => {
		it.each([301, 302, 303, 307, 308])(
			'refuses a %i without following it',
			async (status) => {
				const { fetch, calls } = fetcher(
					() =>
						new Response(null, {
							status,
							headers: { location: 'https://127.0.0.1/c.json' },
						}),
				);
				expect(await reason(fetch(clientId, now))).toBe('redirect');
				expect(calls).toHaveLength(1);
			},
		);
		it('refuses an opaque redirect', async () => {
			const opaque = Object.defineProperty(json(document()), 'type', {
				value: 'opaqueredirect',
			});
			const { fetch } = fetcher(() => opaque);
			expect(await reason(fetch(clientId, now))).toBe('redirect');
		});
	});

	describe('size', () => {
		const padded = (bytes: number) =>
			JSON.stringify(document({ pad: 'x'.repeat(bytes) }));

		it('takes a document up to 5 KB', async () => {
			const body = padded(4000);
			expect(body.length).toBeLessThan(5120);
			await expect(
				fetcher(() => json(body)).fetch(clientId, now),
			).resolves.toBeDefined();
		});
		it('refuses more than 5 KB read from the stream', async () => {
			expect(
				await reason(fetcher(() => json(padded(6000))).fetch(clientId, now)),
			).toBe('too_large');
		});
		it('refuses on a Content-Length over the cap without reading', async () => {
			let cancelled = false;
			const body = new ReadableStream({
				cancel() {
					cancelled = true;
				},
			});
			const response = new Response(body, {
				headers: {
					'content-type': 'application/json',
					'content-length': '999999',
				},
			});
			expect(await reason(fetcher(() => response).fetch(clientId, now))).toBe(
				'too_large',
			);
			expect(cancelled).toBe(true);
		});
		it('stops reading an endless body', async () => {
			let chunks = 0;
			const endless = new ReadableStream<Uint8Array>({
				pull(controller) {
					chunks += 1;
					controller.enqueue(new Uint8Array(1024).fill(32));
				},
			});
			const response = new Response(endless, {
				headers: { 'content-type': 'application/json' },
			});
			expect(await reason(fetcher(() => response).fetch(clientId, now))).toBe(
				'too_large',
			);
			expect(chunks).toBeLessThan(10);
		});
		it('counts bytes, not characters', async () => {
			const body = JSON.stringify(document({ pad: 'é'.repeat(2600) })); // ~5.2 KB in UTF-8, ~2.7k characters
			expect(await reason(fetcher(() => json(body)).fetch(clientId, now))).toBe(
				'too_large',
			);
		});
		it('takes a cap of its own', async () => {
			expect(
				await reason(
					fetcher(() => json(document()), { maxBytes: 20 }).fetch(
						clientId,
						now,
					),
				),
			).toBe('too_large');
		});
	});

	describe('time', () => {
		it('gives up on a transport that never answers, and aborts it', async () => {
			let signal: AbortSignal | null | undefined;
			const { fetch } = fetcher(
				(_url, init) => {
					signal = init.signal;
					return new Promise<Response>(() => undefined);
				},
				{ timeoutMs: 20 },
			);
			expect(await reason(fetch(clientId, now))).toBe('timeout');
			expect(signal?.aborted).toBe(true);
		});
		it('gives up on a body that stalls', async () => {
			const stalled = new ReadableStream<Uint8Array>({
				pull: () => new Promise(() => undefined),
			});
			const { fetch } = fetcher(
				() =>
					new Response(stalled, {
						headers: { 'content-type': 'application/json' },
					}),
				{ timeoutMs: 20 },
			);
			expect(await reason(fetch(clientId, now))).toBe('timeout');
		});
		it('gives up on a resolver that stalls', async () => {
			const { fetch, calls } = fetcher(() => json(document()), {
				timeoutMs: 20,
				resolve: () => new Promise(() => undefined),
			});
			expect(await reason(fetch(clientId, now))).toBe('timeout');
			expect(calls).toHaveLength(0);
		});
		it('defaults to 3 seconds', async () => {
			const real = globalThis.setTimeout;
			const delays: unknown[] = [];
			globalThis.setTimeout = ((fn: () => void, ms?: number) => {
				delays.push(ms);
				return real(fn, ms);
			}) as typeof setTimeout;
			try {
				await fetcher(() => json(document())).fetch(clientId, now);
			} finally {
				globalThis.setTimeout = real;
			}
			expect(delays).toContain(3000);
		});
	});
});
