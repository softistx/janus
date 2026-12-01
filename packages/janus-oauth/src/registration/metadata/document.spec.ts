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
});

describe('back-channel logout fields of a metadata document', () => {
	it('ignores them: a hosted document cannot choose where the provider POSTs', async () => {
		const doc = fetcher(() =>
			json(
				document({
					backchannel_logout_uri: 'https://client.example/logout',
					backchannel_logout_session_required: true,
				}),
			),
		);
		const client = await doc.fetch(clientId, now);
		expect(client).not.toHaveProperty('backchannelLogoutUri');
		expect(client).not.toHaveProperty('backchannelLogoutSessionRequired');
	});
});

describe('post_logout_redirect_uris of a metadata document', () => {
	it('keeps them, de-duplicated, and leaves them absent when the document has none', async () => {
		const out = 'https://client.example/signed-out';
		const withUris = fetcher(() =>
			json(document({ post_logout_redirect_uris: [out, out] })),
		);
		expect(
			(await withUris.fetch(clientId, now)).postLogoutRedirectUris,
		).toEqual([out]);
		const without = fetcher(() => json(document()));
		expect(
			(await without.fetch(clientId, now)).postLogoutRedirectUris,
		).toBeUndefined();
	});

	it('refuses a list that is not strings or holds a URI the rules refuse', async () => {
		for (const bad of [[1], 'https://client.example/out', ['ftp://x.test/o']]) {
			const { fetch } = fetcher(() =>
				json(document({ post_logout_redirect_uris: bad })),
			);
			expect(await reason(fetch(clientId, now))).toBe('invalid_document');
		}
	});
});
