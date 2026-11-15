import { describe, expect, it } from 'bun:test';
import { refused, setup } from '../../test/flow';

describe('dynamic client registration', () => {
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

describe('dynamic registration and the device grant', () => {
	const urn = 'urn:ietf:params:oauth:grant-type:device_code';
	const verificationUri = 'https://id.example.test/device';
	const request = {
		client_name: 'TV',
		redirect_uris: ['https://claude.ai/api/mcp/auth_callback'],
		grant_types: [urn],
	};

	it('refuses the device URN under the restricted policy, whatever the grant', async () => {
		for (const deviceAuthorization of [
			{ verificationUri },
			{ verificationUri, dynamicClients: false },
		]) {
			const { oauth, store } = setup({
				registration: {
					dynamic: {
						redirectUris: ['https://claude.ai/api/mcp/auth_callback'],
					},
				},
				deviceAuthorization,
			});
			expect(await refused(oauth.registerClient(request))).toMatchObject({
				code: 'invalid_client_metadata',
			});
			expect(await store.findClient('anything')).toBeNull();
		}
	});

	it('refuses the device URN with the grant off, and never lists it in an answer', async () => {
		const { oauth } = setup({ registration: { dynamic: 'open' } });
		expect(await refused(oauth.registerClient(request))).toMatchObject({
			code: 'invalid_client_metadata',
		});
		const answer = await oauth.registerClient({
			...request,
			grant_types: ['authorization_code'],
		});
		expect(answer.grant_types).not.toContain(urn);
	});

	it('accepts the device URN with dynamicClients, under the restricted policy too', async () => {
		const { oauth } = setup({
			registration: {
				dynamic: { redirectUris: ['https://claude.ai/api/mcp/auth_callback'] },
			},
			deviceAuthorization: { verificationUri, dynamicClients: true },
		});
		expect((await oauth.registerClient(request)).grant_types).toEqual([urn]);
	});

	it('admits a device client with no redirect under the restricted policy, and refuses a list with nothing usable', async () => {
		const { oauth } = setup({
			registration: {
				dynamic: { redirectUris: ['https://claude.ai/api/mcp/auth_callback'] },
			},
			deviceAuthorization: { verificationUri, dynamicClients: true },
		});
		const answer = await oauth.registerClient({
			client_name: 'TV',
			grant_types: [urn],
		});
		expect(answer.redirect_uris).toEqual([]);
		expect(
			await refused(
				oauth.registerClient({
					client_name: 'TV',
					grant_types: ['refresh_token'],
				}),
			),
		).toMatchObject({ code: 'invalid_client_metadata' });
	});
});
