import { describe, expect, it } from 'bun:test';
import {
	ClientMetadataError,
	createClientMetadataFetcher,
	isMetadataClientId,
	type OAuthMetadataDocumentOptions,
} from './metadata';

const clientId = 'https://client.example/oauth/client.json';
const now = new Date('2026-11-03T12:00:00Z');
const publicResolve = async () => ['93.184.216.34'];

function document(overrides: Record<string, unknown> = {}) {
	return {
		client_id: clientId,
		client_name: 'Example client',
		redirect_uris: ['https://client.example/callback'],
		...overrides,
	};
}

function json(body: unknown, init: ResponseInit = {}): Response {
	return new Response(typeof body === 'string' ? body : JSON.stringify(body), {
		status: 200,
		headers: { 'content-type': 'application/json' },
		...init,
	});
}

/** A fetcher on a canned transport; `calls` records what the transport saw. */
function fetcher(
	respond: (url: string, init: RequestInit) => Response | Promise<Response>,
	options: OAuthMetadataDocumentOptions = {},
) {
	const calls: { url: string; init: RequestInit }[] = [];
	const fetch = createClientMetadataFetcher({
		fetch: async (url, init) => {
			calls.push({ url, init });
			return respond(url, init);
		},
		resolve: publicResolve,
		...options,
	});
	return { fetch, calls };
}

async function reason(promise: Promise<unknown>): Promise<string> {
	try {
		await promise;
	} catch (error) {
		if (error instanceof ClientMetadataError) return error.reason;
		throw error;
	}
	throw new Error('expected a ClientMetadataError');
}

describe('isMetadataClientId', () => {
	it.each([
		clientId,
		'https://client.example/x',
		'https://client.example:8443/a/b',
	])('accepts %s', (id) => {
		expect(isMetadataClientId(id)).toBe(true);
	});
	it.each([
		'client-1',
		'http://client.example/x',
		'https://client.example',
		'https://client.example/',
		'https://client.example/a#f',
		'https://localhost./a',
		'https://foo.localhost./a',
		'https://u:p@client.example/a',
		'https://client.example/a/../b',
		'https://client.example/a/./b',
		'HTTPS://Client.Example/a',
	])('refuses %s', (id) => {
		expect(isMetadataClientId(id)).toBe(false);
	});
});

describe('the metadata document fetcher', () => {
	it('reads a document into a client', async () => {
		const { fetch, calls } = fetcher(() => json(document()));
		expect(await fetch(clientId, now)).toEqual({
			id: clientId,
			name: 'Example client',
			redirectUris: ['https://client.example/callback'],
			source: 'metadata',
			createdAt: now,
			expiresAt: new Date(now.getTime() + 3_600_000),
		});
		expect(calls).toHaveLength(1);
		expect(calls[0]?.url).toBe(clientId);
		expect(calls[0]?.init).toMatchObject({
			method: 'GET',
			redirect: 'manual',
			credentials: 'omit',
		});
	});

	it('names the client after its host when the document has no name, and drops duplicate URIs', async () => {
		const { fetch } = fetcher(() =>
			json(
				document({
					client_name: undefined,
					redirect_uris: [
						'https://client.example/a',
						'https://client.example/a',
					],
				}),
			),
		);
		const client = await fetch(clientId, now);
		expect(client.name).toBe('client.example');
		expect(client.redirectUris).toEqual(['https://client.example/a']);
	});

	it('accepts a content type with parameters, and ignores unknown fields', async () => {
		const { fetch } = fetcher(() =>
			json(document({ logo_uri: 'https://client.example/l.png', jwks: {} }), {
				headers: { 'content-type': 'Application/JSON; charset=utf-8' },
			}),
		);
		await expect(fetch(clientId, now)).resolves.toMatchObject({ id: clientId });
	});

	describe('the client_id', () => {
		it('must be the URL of the document', async () => {
			const { fetch } = fetcher(() =>
				json(document({ client_id: 'https://other.example/c.json' })),
			);
			expect(await reason(fetch(clientId, now))).toBe('client_id_mismatch');
		});
		it('must be present', async () => {
			const { fetch } = fetcher(() => json(document({ client_id: undefined })));
			expect(await reason(fetch(clientId, now))).toBe('client_id_mismatch');
		});
		it('must be a canonical https URL with a path, refused before any request', async () => {
			const { fetch, calls } = fetcher(() => json(document()));
			for (const bad of [
				'client-1',
				'http://client.example/x',
				'https://client.example/',
				'https://client.example/a/../b',
			]) {
				expect(await reason(fetch(bad, now))).toBe('invalid_client_id');
			}
			expect(calls).toHaveLength(0);
		});
	});

	describe('SSRF: addresses', () => {
		const literals = [
			'https://127.0.0.1/c.json',
			'https://10.0.0.5/c.json',
			'https://169.254.169.254/latest/meta-data',
			'https://192.168.0.1:8443/c.json',
			'https://[::1]/c.json',
			'https://[fe80::1]/c.json',
			'https://[fd00::1]/c.json',
			'https://[::ffff:127.0.0.1]/c.json',
			'https://[::ffff:7f00:1]/c.json',
			'https://0.0.0.0/c.json',
			'https://0x7f.1/c.json',
			'https://2130706433/c.json',
			'https://localhost/c.json',
			'https://app.localhost/c.json',
			'https://printer.local/c.json',
			'https://db.internal/c.json',
			'https://intranet/c.json',
		];
		it.each(literals)('refuses %s without a request', async (id) => {
			const { fetch, calls } = fetcher(() => json(document({ client_id: id })));
			expect(await reason(fetch(id, now))).toBe('blocked_address');
			expect(calls).toHaveLength(0);
		});

		it('refuses a literal even with resolve switched off', async () => {
			const { fetch, calls } = fetcher(() => json(document()), {
				resolve: false,
			});
			expect(await reason(fetch('https://127.0.0.1/c.json', now))).toBe(
				'blocked_address',
			);
			expect(calls).toHaveLength(0);
		});

		it('refuses a name that resolves to a private address, even among public ones', async () => {
			for (const address of [
				'127.0.0.1',
				'10.1.2.3',
				'169.254.169.254',
				'::1',
				'fc00::1',
				'::ffff:10.0.0.1',
			]) {
				const { fetch, calls } = fetcher(() => json(document()), {
					resolve: async () => ['93.184.216.34', address],
				});
				expect(await reason(fetch(clientId, now))).toBe('blocked_address');
				expect(calls).toHaveLength(0);
			}
		});

		it('refuses a name that does not resolve, or resolves to nothing', async () => {
			const failing = fetcher(() => json(document()), {
				resolve: async () => {
					throw new Error('ENOTFOUND');
				},
			});
			expect(await reason(failing.fetch(clientId, now))).toBe('unresolvable');
			const empty = fetcher(() => json(document()), {
				resolve: async () => [],
			});
			expect(await reason(empty.fetch(clientId, now))).toBe('unresolvable');
			expect(failing.calls.length + empty.calls.length).toBe(0);
		});

		it('resolves the host name in lower case, and only the host', async () => {
			const seen: string[] = [];
			const { fetch } = fetcher(() => json(document()), {
				resolve: async (host) => {
					seen.push(host);
					return ['93.184.216.34'];
				},
			});
			await fetch(clientId, now);
			expect(seen).toEqual(['client.example']);
		});

		it('trusts resolve: false for names, so a pinned transport owns the check', async () => {
			let resolved = false;
			const { fetch, calls } = fetcher(() => json(document()), {
				resolve: false,
			});
			resolved = calls.length > 0;
			await fetch(clientId, now);
			expect(resolved).toBe(false);
			expect(calls).toHaveLength(1);
		});
	});

	describe('SSRF: the allow-list', () => {
		it('refuses a host outside it, before any request', async () => {
			const { fetch, calls } = fetcher(() => json(document()), {
				allowHosts: ['other.example'],
			});
			expect(await reason(fetch(clientId, now))).toBe('host_not_allowed');
			expect(calls).toHaveLength(0);
		});
		it('takes exact names and *.suffix wildcards, case-insensitively, but not the bare suffix', async () => {
			const ok = fetcher(() => json(document()), {
				allowHosts: ['CLIENT.example'],
			});
			await expect(ok.fetch(clientId, now)).resolves.toBeDefined();
			const wild = fetcher(() => json(document()), {
				allowHosts: ['*.example'],
			});
			await expect(wild.fetch(clientId, now)).resolves.toBeDefined();
			const bare = fetcher(
				() => json(document({ client_id: 'https://example/c.json' })),
				{ allowHosts: ['*.example'] },
			);
			expect(await reason(bare.fetch('https://example/c.json', now))).toBe(
				'host_not_allowed',
			);
			const lookalike = fetcher(() => json(document()), {
				allowHosts: ['*.ent.example'],
			});
			expect(await reason(lookalike.fetch(clientId, now))).toBe(
				'host_not_allowed',
			);
		});
		it('does not lift the address check', async () => {
			const { fetch } = fetcher(() => json(document()), {
				allowHosts: ['client.example'],
				resolve: async () => ['10.0.0.1'],
			});
			expect(await reason(fetch(clientId, now))).toBe('blocked_address');
		});
	});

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

	describe('the answer', () => {
		it('must be 200', async () => {
			for (const status of [201, 204, 404, 500]) {
				const { fetch } = fetcher(() => json(document(), { status }));
				expect(await reason(fetch(clientId, now))).toBe('status');
			}
		});
		it('must be application/json', async () => {
			for (const type of ['text/html', 'text/plain', '']) {
				const { fetch } = fetcher(() =>
					json(document(), {
						headers: type === '' ? {} : { 'content-type': type },
					}),
				);
				expect(await reason(fetch(clientId, now))).toBe('content_type');
			}
		});
		it('must be JSON, an object', async () => {
			expect(
				await reason(fetcher(() => json('{nope')).fetch(clientId, now)),
			).toBe('invalid_json');
			expect(
				await reason(fetcher(() => json('[1]')).fetch(clientId, now)),
			).toBe('invalid_document');
			expect(
				await reason(fetcher(() => json('null')).fetch(clientId, now)),
			).toBe('invalid_document');
		});
		it('a transport failure is a network failure', async () => {
			const { fetch } = fetcher(() => {
				throw new TypeError('connection refused');
			});
			expect(await reason(fetch(clientId, now))).toBe('network');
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

	describe('the document', () => {
		const refusing = async (overrides: Record<string, unknown>) =>
			reason(fetcher(() => json(document(overrides))).fetch(clientId, now));

		it('needs redirect URIs that follow the redirect URI rules', async () => {
			expect(await refusing({ redirect_uris: undefined })).toBe(
				'invalid_document',
			);
			expect(await refusing({ redirect_uris: [] })).toBe('invalid_document');
			expect(
				await refusing({ redirect_uris: 'https://client.example/cb' }),
			).toBe('invalid_document');
			expect(await refusing({ redirect_uris: [1] })).toBe('invalid_document');
			expect(
				await refusing({ redirect_uris: ['http://client.example/cb'] }),
			).toBe('invalid_document');
			expect(await refusing({ redirect_uris: ['myapp://cb'] })).toBe(
				'invalid_document',
			);
			expect(
				await refusing({ redirect_uris: ['https://client.example/cb#f'] }),
			).toBe('invalid_document');
			expect(
				await refusing({
					redirect_uris: Array.from(
						{ length: 21 },
						(_, i) => `https://client.example/${i}`,
					),
				}),
			).toBe('invalid_document');
		});
		it('allows loopback redirect URIs for native clients', async () => {
			const { fetch } = fetcher(() =>
				json(
					document({
						redirect_uris: ['http://127.0.0.1:8080/cb', 'http://localhost/cb'],
					}),
				),
			);
			expect((await fetch(clientId, now)).redirectUris).toHaveLength(2);
		});
		it('refuses a client that wants a secret', async () => {
			expect(
				await refusing({ token_endpoint_auth_method: 'client_secret_basic' }),
			).toBe('invalid_document');
			expect(
				await refusing({ token_endpoint_auth_method: 'client_secret_post' }),
			).toBe('invalid_document');
			const { fetch } = fetcher(() =>
				json(document({ token_endpoint_auth_method: 'none' })),
			);
			await expect(fetch(clientId, now)).resolves.toBeDefined();
		});
		it('refuses a name that is not text', async () => {
			expect(await refusing({ client_name: 5 })).toBe('invalid_document');
			expect(await refusing({ client_name: 'a\nb' })).toBe('invalid_document');
			expect(await refusing({ client_name: 'x'.repeat(101) })).toBe(
				'invalid_document',
			);
		});
	});

	describe('the cache lifetime', () => {
		const expiry = async (headers: Record<string, string>) =>
			(
				await fetcher(() =>
					json(document(), {
						headers: { 'content-type': 'application/json', ...headers },
					}),
				).fetch(clientId, now)
			).expiresAt;

		it('follows Cache-Control: max-age', async () => {
			expect(await expiry({ 'cache-control': 'max-age=300' })).toEqual(
				new Date(now.getTime() + 300_000),
			);
		});
		it('is immediate for no-store', async () => {
			expect(await expiry({ 'cache-control': 'no-store' })).toEqual(now);
		});
		it('is capped at 24 hours, and the cap and default are options', async () => {
			expect(await expiry({ 'cache-control': 'max-age=9999999' })).toEqual(
				new Date(now.getTime() + 86_400_000),
			);
			const short = fetcher(() => json(document()), {
				defaultTtl: '5m',
				maxTtl: '10m',
			});
			expect((await short.fetch(clientId, now)).expiresAt).toEqual(
				new Date(now.getTime() + 300_000),
			);
		});
	});

	it('refuses bad options at wiring time', () => {
		expect(() => createClientMetadataFetcher({ timeoutMs: 0 })).toThrow(
			TypeError,
		);
		expect(() => createClientMetadataFetcher({ maxBytes: -1 })).toThrow(
			TypeError,
		);
		expect(() =>
			createClientMetadataFetcher({ defaultTtl: 'soon' as '1h' }),
		).toThrow(TypeError);
	});
});
