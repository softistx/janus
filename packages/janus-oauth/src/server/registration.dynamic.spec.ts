import { describe, expect, it } from 'bun:test';
import {
	ada,
	codeOf,
	query,
	refused,
	setup,
	tokenRequest,
} from '../../test/flow';
import { OAuthError } from './errors';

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
				grantTypes: ['authorization_code', 'refresh_token'],
			});
		});

		it('accepts the device grant URN only with deviceAuthorization.dynamicClients', async () => {
			const urn = 'urn:ietf:params:oauth:grant-type:device_code';
			const { oauth, store } = setup({
				registration: { dynamic: 'open' },
				deviceAuthorization: {
					verificationUri: 'https://id.example.test/device',
					dynamicClients: true,
				},
			});
			const answer = await oauth.registerClient({
				...body,
				grant_types: [urn],
			});
			expect(answer.grant_types).toEqual([urn]);
			expect((await store.findClient(answer.client_id))?.grantTypes).toEqual([
				urn,
			]);
		});

		it('a device-only client registers without a redirect URI, an authorization_code one still needs one', async () => {
			const urn = 'urn:ietf:params:oauth:grant-type:device_code';
			const { oauth, store } = setup({
				registration: { dynamic: 'open' },
				deviceAuthorization: {
					verificationUri: 'https://id.example.test/device',
					dynamicClients: true,
				},
			});
			for (const extra of [{}, { redirect_uris: [] }]) {
				const answer = await oauth.registerClient({
					client_name: 'TV',
					grant_types: [urn],
					...extra,
				});
				expect(answer.redirect_uris).toEqual([]);
				expect(
					(await store.findClient(answer.client_id))?.redirectUris,
				).toEqual([]);
			}
			for (const grantTypes of [[urn, 'authorization_code'], undefined]) {
				expect(
					await refused(
						oauth.registerClient({
							client_name: 'TV',
							grant_types: grantTypes,
						}),
					),
				).toMatchObject({ code: 'invalid_redirect_uri' });
			}
			for (const nothingUsable of [['refresh_token'], []]) {
				expect(
					await refused(
						oauth.registerClient({
							client_name: 'TV',
							grant_types: nothingUsable,
						}),
					),
				).toMatchObject({ code: 'invalid_client_metadata' });
			}
			expect(
				await refused(
					oauth.registerClient({
						client_name: 'TV',
						grant_types: [urn],
						redirect_uris: ['http://example.com/cb'],
					}),
				),
			).toMatchObject({ code: 'invalid_redirect_uri' });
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
				{ token_endpoint_auth_method: 'private_key_jwt' },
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
});
