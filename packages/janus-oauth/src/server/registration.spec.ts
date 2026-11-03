import { describe, expect, it } from 'bun:test';
import { ClientMetadataError } from '../registration/metadata';
import { ada } from './consent.fixtures';
import { OAuthError } from './errors';
import {
	codeOf,
	query,
	redirectUri,
	refused,
	setup,
	tokenRequest,
} from './flow.fixtures';
import type { OAuthServerOptions } from './options';

const clientUrl = 'https://app.example/oauth/client.json';
const callback = 'https://app.example/callback';
const clientDocument = {
	client_id: clientUrl,
	client_name: 'Document client',
	redirect_uris: [callback],
};

function transport(
	respond: () => Response = () =>
		new Response(JSON.stringify(clientDocument), {
			headers: { 'content-type': 'application/json' },
		}),
) {
	const calls: string[] = [];
	const fetch = async (url: string) => {
		calls.push(url);
		return respond();
	};
	return { calls, fetch };
}

const publicHost = async () => ['93.184.216.34'];

function withDocuments(
	t: ReturnType<typeof transport>,
): NonNullable<OAuthServerOptions['registration']> {
	return { metadataDocuments: { fetch: t.fetch, resolve: publicHost } };
}

describe('dynamic client registration', () => {
	const body = {
		client_name: 'Native tool',
		redirect_uris: ['https://claude.ai/api/mcp/auth_callback'],
	};

	describe('off', () => {
		it('is the default, and refuses', async () => {
			const { oauth } = setup();
			expect(oauth.registration).toEqual({
				dynamic: 'off',
				metadataDocuments: false,
			});
			expect(await refused(oauth.registerClient(body))).toMatchObject({
				code: 'invalid_request',
			});
			expect(await refused(oauth.registerClient(body))).toBeInstanceOf(
				OAuthError,
			);
		});
		it('stores nothing', async () => {
			const { oauth, store } = setup({ registration: { dynamic: 'off' } });
			await refused(oauth.registerClient(body));
			expect(await store.findClient('anything')).toBeNull();
		});
	});

	describe('open', () => {
		const open = () => setup({ registration: { dynamic: 'open' } });

		it('registers a public client and answers the RFC 7591 body', async () => {
			const { oauth, store, clock } = open();
			expect(oauth.registration.dynamic).toBe('open');
			const answer = await oauth.registerClient({
				...body,
				redirect_uris: [
					'https://anywhere.example/cb',
					'http://127.0.0.1:9000/cb',
				],
				grant_types: ['authorization_code', 'refresh_token'],
				response_types: ['code'],
				token_endpoint_auth_method: 'none',
				scope: 'ignored',
			});
			expect(answer).toMatchObject({
				client_name: 'Native tool',
				redirect_uris: [
					'https://anywhere.example/cb',
					'http://127.0.0.1:9000/cb',
				],
				token_endpoint_auth_method: 'none',
				grant_types: ['authorization_code', 'refresh_token'],
				response_types: ['code'],
				client_id_issued_at: Math.floor(clock.now().getTime() / 1000),
			});
			expect(answer).not.toHaveProperty('client_secret');
			const bare = await oauth.registerClient(body);
			expect(bare.grant_types).toEqual(['authorization_code', 'refresh_token']);
			expect(await store.findClient(answer.client_id)).toEqual({
				id: answer.client_id,
				name: 'Native tool',
				redirectUris: answer.redirect_uris,
				source: 'registered',
				createdAt: clock.now(),
				expiresAt: null,
			});
		});

		it('mints a new, unguessable client_id each time', async () => {
			const { oauth } = open();
			const a = await oauth.registerClient(body);
			const b = await oauth.registerClient(body);
			expect(a.client_id).not.toBe(b.client_id);
			expect(a.client_id.length).toBeGreaterThanOrEqual(43);
		});

		it('names a client without a name', async () => {
			const { oauth } = open();
			const answer = await oauth.registerClient({
				redirect_uris: ['https://a.example/cb'],
			});
			expect(answer.client_name).toBe('Unnamed client');
		});

		it('still applies the redirect URI rules', async () => {
			const { oauth } = open();
			for (const uri of [
				'http://client.example/cb',
				'myapp://cb',
				'https://client.example/cb#x',
				'https://u:p@client.example/cb',
				'https://*.example/cb',
				'nope',
			]) {
				expect(
					await refused(oauth.registerClient({ redirect_uris: [uri] })),
				).toMatchObject({
					code: 'invalid_redirect_uri',
				});
			}
		});

		it('refuses a request that is not usable', async () => {
			const { oauth } = open();
			const uris = ['https://a.example/cb'];
			for (const bad of [null, 'x', [], 5]) {
				expect(await refused(oauth.registerClient(bad))).toMatchObject({
					code: 'invalid_client_metadata',
				});
			}
			for (const bad of [
				{},
				{ redirect_uris: [] },
				{ redirect_uris: 'https://a.example/cb' },
				{ redirect_uris: [3] },
				{
					redirect_uris: Array.from(
						{ length: 11 },
						(_, i) => `https://a.example/${i}`,
					),
				},
			]) {
				expect(await refused(oauth.registerClient(bad))).toMatchObject({
					code: 'invalid_redirect_uri',
				});
			}
			for (const extra of [
				{ token_endpoint_auth_method: 'client_secret_basic' },
				{ grant_types: ['password'] },
				{ grant_types: 'authorization_code' },
				{ response_types: ['token'] },
				{ client_name: 7 },
				{ client_name: 'x\u0007' },
				{ client_name: 'x\u202e' },
				{ client_name: 'x\u2066' },
				{ client_name: 'x'.repeat(101) },
			]) {
				expect(
					await refused(
						oauth.registerClient({ redirect_uris: uris, ...extra }),
					),
				).toMatchObject({ code: 'invalid_client_metadata' });
			}
		});

		it('the registered client runs the whole flow, with its exact redirect URI', async () => {
			const { oauth, auth } = open();
			const user = await auth.create(ada);
			const client = await oauth.registerClient(body);
			const authorized = await oauth.authorize(
				query({
					client_id: client.client_id,
					redirect_uri: client.redirect_uris[0],
				}),
			);
			expect(authorized.client).toEqual({
				id: client.client_id,
				name: 'Native tool',
			});
			const { redirectTo } = await oauth.approve(user, authorized.requestId);
			const tokens = await oauth.exchangeCode(
				tokenRequest(codeOf(redirectTo), {
					client_id: client.client_id,
					redirect_uri: client.redirect_uris[0],
				}),
			);
			expect(tokens.access_token).toBeDefined();
			expect(
				await refused(
					oauth.authorize(
						query({
							client_id: client.client_id,
							redirect_uri: 'https://claude.ai/other',
						}),
					),
				),
			).toMatchObject({ code: 'invalid_request' });
		});
	});

	describe('restricted to redirect URIs', () => {
		const restricted = () =>
			setup({
				registration: {
					dynamic: {
						redirectUris: [
							'https://claude.ai/api/mcp/auth_callback',
							'https://claude.com/api/mcp/auth_callback',
							'http://127.0.0.1/callback',
							'http://localhost:7000/fixed',
						],
					},
				},
			});

		it('accepts the listed URIs and a loopback entry on any port', async () => {
			const { oauth } = restricted();
			expect(oauth.registration.dynamic).toBe('restricted');
			for (const uri of [
				'https://claude.ai/api/mcp/auth_callback',
				'https://claude.com/api/mcp/auth_callback',
				'http://127.0.0.1:49152/callback',
				'http://localhost:7000/fixed',
			]) {
				await expect(
					oauth.registerClient({ redirect_uris: [uri] }),
				).resolves.toMatchObject({
					redirect_uris: [uri],
				});
			}
		});

		it('refuses any other URI with invalid_redirect_uri, and stores nothing', async () => {
			const { oauth, store } = restricted();
			const stored: unknown[] = [];
			const upsert = store.upsertClient.bind(store);
			store.upsertClient = async (client) => {
				stored.push(client);
				return upsert(client);
			};
			for (const uri of [
				'https://evil.example/cb',
				'https://claude.ai/api/mcp/auth_callback/',
				'https://claude.ai/api/mcp/auth_callback?x=1',
				'https://claude.ai.evil.example/api/mcp/auth_callback',
				'http://127.0.0.1:49152/other',
				'http://localhost:7001/fixed',
				'http://[::1]:5/callback',
			]) {
				expect(
					await refused(oauth.registerClient({ redirect_uris: [uri] })),
				).toMatchObject({
					code: 'invalid_redirect_uri',
				});
			}
			expect(stored).toEqual([]);
		});

		it('refuses a request with one URI outside the list among good ones', async () => {
			const { oauth } = restricted();
			expect(
				await refused(
					oauth.registerClient({
						redirect_uris: [
							'https://claude.ai/api/mcp/auth_callback',
							'https://evil.example/cb',
						],
					}),
				),
			).toMatchObject({ code: 'invalid_redirect_uri' });
		});

		it('refuses a list that cannot be registered at wiring time', () => {
			for (const redirectUris of [
				[],
				['http://example.com/cb'],
				['https://a.example/*'],
				['nope'],
			]) {
				expect(() =>
					setup({ registration: { dynamic: { redirectUris } } }),
				).toThrow(TypeError);
			}
		});
	});
});

describe('Client ID Metadata Documents', () => {
	it('are off unless asked for: a URL client_id is an unknown client', async () => {
		const { oauth } = setup();
		const error = await refused(
			oauth.authorize(query({ client_id: clientUrl, redirect_uri: callback })),
		);
		expect(error).toMatchObject({ code: 'invalid_client' });
		expect((error as OAuthError).redirectTo).toBeUndefined();
	});

	it('fetch the document on authorize, and run the flow with that client', async () => {
		const t = transport();
		const { oauth, auth, store, ready } = setup({
			registration: withDocuments(t),
		});
		await ready;
		expect(oauth.registration.metadataDocuments).toBe(true);
		const user = await auth.create(ada);

		const authorized = await oauth.authorize(
			query({ client_id: clientUrl, redirect_uri: callback }),
		);
		expect(authorized.client).toEqual({
			id: clientUrl,
			name: 'Document client',
		});
		expect(t.calls).toEqual([clientUrl]);
		expect(await store.findClient(clientUrl)).toMatchObject({
			source: 'metadata',
			redirectUris: [callback],
		});

		const { redirectTo } = await oauth.approve(user, authorized.requestId);
		const tokens = await oauth.exchangeCode(
			tokenRequest(codeOf(redirectTo), {
				client_id: clientUrl,
				redirect_uri: callback,
			}),
		);
		expect(tokens.token_type).toBe('Bearer');
		expect(t.calls).toHaveLength(1); // consent and exchange read the stored client
	});

	it('use a redirect URI the document does not list: refused, not redirected', async () => {
		const t = transport();
		const { oauth } = setup({ registration: withDocuments(t) });
		const error = await refused(
			oauth.authorize(
				query({
					client_id: clientUrl,
					redirect_uri: 'https://app.example/other',
				}),
			),
		);
		expect(error).toMatchObject({ code: 'invalid_request' });
		expect((error as OAuthError).redirectTo).toBeUndefined();
	});

	describe('cache', () => {
		it('serves the stored client until its lifetime ends, then fetches again', async () => {
			const t = transport(
				() =>
					new Response(JSON.stringify(clientDocument), {
						headers: {
							'content-type': 'application/json',
							'cache-control': 'max-age=60',
						},
					}),
			);
			const { oauth, clock } = setup({ registration: withDocuments(t) });
			const ask = () =>
				oauth.authorize(
					query({ client_id: clientUrl, redirect_uri: callback }),
				);
			await ask();
			clock.advance(59_000);
			await ask();
			expect(t.calls).toHaveLength(1);
			clock.advance(1_000);
			await ask();
			expect(t.calls).toHaveLength(2);
		});

		it('fetches every time for no-store', async () => {
			const t = transport(
				() =>
					new Response(JSON.stringify(clientDocument), {
						headers: {
							'content-type': 'application/json',
							'cache-control': 'no-store',
						},
					}),
			);
			const { oauth } = setup({ registration: withDocuments(t) });
			await oauth.authorize(
				query({ client_id: clientUrl, redirect_uri: callback }),
			);
			await oauth.authorize(
				query({ client_id: clientUrl, redirect_uri: callback }),
			);
			expect(t.calls).toHaveLength(2);
		});

		it('picks up a changed document, and a withdrawn redirect URI', async () => {
			let current: unknown = clientDocument;
			const t = transport(
				() =>
					new Response(JSON.stringify(current), {
						headers: {
							'content-type': 'application/json',
							'cache-control': 'max-age=1',
						},
					}),
			);
			const { oauth, clock } = setup({ registration: withDocuments(t) });
			await oauth.authorize(
				query({ client_id: clientUrl, redirect_uri: callback }),
			);
			current = {
				...clientDocument,
				client_name: 'Renamed',
				redirect_uris: ['https://app.example/new'],
			};
			clock.advance(1_000);
			expect(
				(
					await oauth.authorize(
						query({
							client_id: clientUrl,
							redirect_uri: 'https://app.example/new',
						}),
					)
				).client.name,
			).toBe('Renamed');
			clock.advance(1_000);
			expect(
				await refused(
					oauth.authorize(
						query({ client_id: clientUrl, redirect_uri: callback }),
					),
				),
			).toMatchObject({ code: 'invalid_request' });
		});

		it('does not serve a stale client when the refetch fails', async () => {
			let ok = true;
			const t = transport(() =>
				ok
					? new Response(JSON.stringify(clientDocument), {
							headers: {
								'content-type': 'application/json',
								'cache-control': 'max-age=1',
							},
						})
					: new Response('down', { status: 503 }),
			);
			const { oauth, clock } = setup({ registration: withDocuments(t) });
			await oauth.authorize(
				query({ client_id: clientUrl, redirect_uri: callback }),
			);
			ok = false;
			clock.advance(1_000);
			expect(
				await refused(
					oauth.authorize(
						query({ client_id: clientUrl, redirect_uri: callback }),
					),
				),
			).toMatchObject({ code: 'invalid_client' });
		});
	});

	it('share one fetch between concurrent authorizations of the same client', async () => {
		const t = transport();
		const { oauth } = setup({ registration: withDocuments(t) });
		const ask = () =>
			oauth.authorize(query({ client_id: clientUrl, redirect_uri: callback }));
		await Promise.all([ask(), ask(), ask()]);
		expect(t.calls).toHaveLength(1);
	});

	describe('a document that cannot be used', () => {
		it('is invalid_client with a generic message, the reason kept as the cause', async () => {
			const t = transport(
				() =>
					new Response(
						JSON.stringify({
							...clientDocument,
							client_id: 'https://evil.example/x',
						}),
						{ headers: { 'content-type': 'application/json' } },
					),
			);
			const { oauth } = setup({ registration: withDocuments(t) });
			const error = (await refused(
				oauth.authorize(
					query({ client_id: clientUrl, redirect_uri: callback }),
				),
			)) as OAuthError;
			expect(error).toMatchObject({ code: 'invalid_client', status: 401 });
			expect(error.redirectTo).toBeUndefined();
			expect(error.message).not.toContain('evil.example');
			expect(error.cause).toBeInstanceOf(ClientMetadataError);
			expect((error.cause as ClientMetadataError).reason).toBe(
				'client_id_mismatch',
			);
		});

		it('says the same whether the host is private, down or lying', async () => {
			const messages = new Set<string>();
			for (const options of [
				{ resolve: async () => ['10.0.0.1'] },
				{
					resolve: async () => {
						throw new Error('ENOTFOUND');
					},
				},
				{
					resolve: publicHost,
					fetch: async () => new Response('x', { status: 500 }),
				},
			]) {
				const { oauth } = setup({
					registration: {
						metadataDocuments: { fetch: transport().fetch, ...options },
					},
				});
				const error = (await refused(
					oauth.authorize(
						query({ client_id: clientUrl, redirect_uri: callback }),
					),
				)) as OAuthError;
				messages.add(error.message);
			}
			expect(messages.size).toBe(1);
		});

		it('never reaches the network for a private literal', async () => {
			const t = transport();
			const { oauth } = setup({ registration: withDocuments(t) });
			for (const id of [
				'https://127.0.0.1/c.json',
				'https://[::1]/c.json',
				'https://169.254.169.254/c.json',
			]) {
				expect(
					await refused(
						oauth.authorize(query({ client_id: id, redirect_uri: callback })),
					),
				).toMatchObject({ code: 'invalid_client' });
			}
			expect(t.calls).toHaveLength(0);
		});

		it('is not stored', async () => {
			const t = transport(
				() =>
					new Response('{}', {
						headers: { 'content-type': 'application/json' },
					}),
			);
			const { oauth, store } = setup({ registration: withDocuments(t) });
			await refused(
				oauth.authorize(
					query({ client_id: clientUrl, redirect_uri: callback }),
				),
			);
			expect(await store.findClient(clientUrl)).toBeNull();
		});
	});

	it('honour the host allow-list', async () => {
		const t = transport();
		const { oauth } = setup({
			registration: {
				metadataDocuments: {
					fetch: t.fetch,
					resolve: publicHost,
					allowHosts: ['claude.ai'],
				},
			},
		});
		expect(
			await refused(
				oauth.authorize(
					query({ client_id: clientUrl, redirect_uri: callback }),
				),
			),
		).toMatchObject({ code: 'invalid_client' });
		expect(t.calls).toHaveLength(0);
	});

	it('leave a registered client alone, even when its id looks like a URL', async () => {
		const t = transport();
		const { oauth, store, clock } = setup({ registration: withDocuments(t) });
		await store.upsertClient({
			id: clientUrl,
			name: 'Registered by hand',
			redirectUris: [redirectUri],
			source: 'registered',
			createdAt: clock.now(),
			expiresAt: null,
		});
		const view = await oauth.authorize(query({ client_id: clientUrl }));
		expect(view.client.name).toBe('Registered by hand');
		expect(t.calls).toHaveLength(0);
	});

	it('are not served from the store once the feature is off', async () => {
		const t = transport();
		const first = setup({ registration: withDocuments(t) });
		await first.oauth.authorize(
			query({ client_id: clientUrl, redirect_uri: callback }),
		);
		const off = setup();
		await off.store.upsertClient(
			(await first.store.findClient(clientUrl)) as never,
		);
		expect(
			await refused(
				off.oauth.authorize(
					query({ client_id: clientUrl, redirect_uri: callback }),
				),
			),
		).toMatchObject({ code: 'invalid_client' });
	});
});
