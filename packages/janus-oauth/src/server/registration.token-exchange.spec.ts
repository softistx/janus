import { describe, expect, it } from 'bun:test';
import { refused, setup } from '../../test/flow';
import { describeDocument } from '../registration/document';
import { ClientMetadataError } from '../registration/errors';
import { TOKEN_EXCHANGE_GRANT } from '../store/types';

const policy = () => ({ mode: 'delegation' as const });
const exchanging = () => setup({ tokenExchange: { policy } });
const confidential = {
	tokenEndpointAuthMethod: 'client_secret_basic',
} as const;

describe('registering a client for the token exchange grant', () => {
	it('names the grant by its RFC 8693 URN', () => {
		expect(TOKEN_EXCHANGE_GRANT).toBe(
			'urn:ietf:params:oauth:grant-type:token-exchange',
		);
	});

	it('accepts a confidential client that lists it beside the code grant', async () => {
		const { oauth, store } = exchanging();
		const created = await oauth.createClient({
			name: 'Agent',
			redirectUris: ['https://agent.example.test/cb'],
			grantTypes: ['authorization_code', TOKEN_EXCHANGE_GRANT],
			...confidential,
		});
		expect(created.clientSecret).not.toBeNull();
		expect((await store.findClient(created.client.id))?.grantTypes).toEqual([
			'authorization_code',
			TOKEN_EXCHANGE_GRANT,
		]);
	});

	it('accepts an exchange-only client with no redirect URI', async () => {
		const { oauth, store } = exchanging();
		const created = await oauth.createClient({
			name: 'Worker',
			redirectUris: [],
			grantTypes: [TOKEN_EXCHANGE_GRANT],
			...confidential,
		});
		const record = await store.findClient(created.client.id);
		expect(record?.grantTypes).toEqual([TOKEN_EXCHANGE_GRANT]);
		expect(record?.redirectUris).toEqual([]);
	});

	it('still refuses a list with no usable grant', async () => {
		const { oauth } = exchanging();
		await expect(
			oauth.createClient({
				name: 'Inert',
				redirectUris: [],
				grantTypes: ['refresh_token'],
				...confidential,
			}),
		).rejects.toThrow('grantTypes must hold authorization_code');
	});

	it('refuses a public client with a TypeError that names the auth method', async () => {
		const { oauth } = exchanging();
		for (const method of [undefined, 'none'] as const) {
			const attempt = oauth.createClient({
				name: 'Public',
				redirectUris: [],
				grantTypes: [TOKEN_EXCHANGE_GRANT],
				...(method === undefined ? {} : { tokenEndpointAuthMethod: method }),
			});
			await expect(attempt).rejects.toBeInstanceOf(TypeError);
			await expect(attempt).rejects.toThrow('client_secret_basic');
		}
	});

	it('refuses the grant with a TypeError when the server has no tokenExchange option', async () => {
		const { oauth } = setup();
		const attempt = oauth.createClient({
			name: 'Worker',
			redirectUris: [],
			grantTypes: [TOKEN_EXCHANGE_GRANT],
			...confidential,
		});
		await expect(attempt).rejects.toBeInstanceOf(TypeError);
		await expect(attempt).rejects.toThrow('tokenExchange');
	});

	it('never implies the grant: a client with no list gets the two browser grants', async () => {
		const { oauth, store } = exchanging();
		const created = await oauth.createClient({
			name: 'Plain',
			redirectUris: ['https://plain.example.test/cb'],
			...confidential,
		});
		expect(
			(await store.findClient(created.client.id))?.grantTypes,
		).toBeUndefined();
	});
});

describe('dynamic registration and metadata documents', () => {
	it('refuse the grant with invalid_client_metadata, even when the server offers it', async () => {
		for (const options of [
			{ registration: { dynamic: 'open' as const } },
			{
				registration: { dynamic: 'open' as const },
				tokenExchange: { policy },
			},
		]) {
			const { oauth } = setup(options);
			expect(
				await refused(
					oauth.registerClient({
						client_name: 'Agent',
						redirect_uris: ['https://claude.ai/api/mcp/auth_callback'],
						token_endpoint_auth_method: 'client_secret_basic',
						grant_types: ['authorization_code', TOKEN_EXCHANGE_GRANT],
					}),
				),
			).toMatchObject({ code: 'invalid_client_metadata' });
		}
	});

	it('refuse a metadata document that lists the grant', () => {
		const url = 'https://app.example/oauth/client.json';
		const document = {
			client_id: url,
			client_name: 'Doc',
			redirect_uris: ['https://app.example/callback'],
			grant_types: [TOKEN_EXCHANGE_GRANT],
		};
		let caught: unknown;
		try {
			describeDocument(url, document, 'app.example');
		} catch (error) {
			caught = error;
		}
		expect(caught).toBeInstanceOf(ClientMetadataError);
		expect((caught as ClientMetadataError).message).toContain('grant_types');
	});
});
