import { describe, expect, it } from 'bun:test';
import { refused, setup } from '../../test/flow';

describe('dynamic client registration', () => {
	const body = {
		client_name: 'Native tool',
		redirect_uris: ['https://claude.ai/api/mcp/auth_callback'],
	};

	describe('open', () => {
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
	});
});
