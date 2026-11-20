import { describe, expect, it } from 'bun:test';
import { refused } from '../../test/flow';
import { get, wire } from '../http/endpoints.fixtures';
import { jwtSetup } from '../jwt/jwt.fixtures';
import { describeDocument } from '../registration/document';
import { CLIENT_CREDENTIALS_GRANT } from '../store/types';
import { openResources } from './client-credentials.fixtures';

describe('client_credentials: registration', () => {
	it('createClient validates the grant and the scope lists', async () => {
		const on = (
			await jwtSetup({ clientCredentials: true, resources: openResources })
		).oauth;
		const off = (await jwtSetup()).oauth;
		const base = {
			name: 'Machine',
			redirectUris: [],
			tokenEndpointAuthMethod: 'client_secret_basic',
			grantTypes: [CLIENT_CREDENTIALS_GRANT],
		} as const;
		const made = await on.createClient({
			...base,
			allowedScopes: ['read', 'read'],
			defaultScopes: ['read'],
		});
		expect(made.clientSecret).toBeString();
		const bad = [
			[off, base],
			[on, { ...base, tokenEndpointAuthMethod: 'none' }],
			[on, { ...base, defaultScopes: ['read'] }],
			[on, { ...base, allowedScopes: ['a b'] }],
			[on, { ...base, allowedScopes: ['read'], defaultScopes: ['write'] }],
			[
				on,
				{
					name: 'x',
					redirectUris: ['https://x.example.test/cb'],
					allowedScopes: ['read'],
				},
			],
		] as const;
		for (const [server, input] of bad) {
			expect(await refused(server.createClient(input as never))).toBeInstanceOf(
				TypeError,
			);
		}
	});

	it('lists the grant in the metadata only when enabled', async () => {
		for (const [clientCredentials, listed] of [
			[true, true],
			[false, false],
		] as const) {
			const { endpoints } = wire({
				clientCredentials,
				resources: openResources,
			});
			const body = (await (
				await endpoints.metadata(get('/.well-known/oauth-authorization-server'))
			).json()) as { grant_types_supported: string[] };
			expect(
				body.grant_types_supported.includes(CLIENT_CREDENTIALS_GRANT),
			).toBe(listed);
		}
	});

	it('is not registrable dynamically', async () => {
		const env = await jwtSetup({
			clientCredentials: true,
			resources: openResources,
			registration: { dynamic: 'open' },
		});
		expect(
			await refused(
				env.oauth.registerClient({
					redirect_uris: ['https://x.example.test/cb'],
					grant_types: [CLIENT_CREDENTIALS_GRANT],
				}),
			),
		).toMatchObject({ code: 'invalid_client_metadata' });
	});

	it('is not offered to a client known by a metadata document', () => {
		expect(() =>
			describeDocument(
				'https://app.example.test/client.json',
				{
					client_id: 'https://app.example.test/client.json',
					redirect_uris: ['https://app.example.test/cb'],
					grant_types: [CLIENT_CREDENTIALS_GRANT],
				},
				'app.example.test',
			),
		).toThrow(/client_credentials grant is not offered/);
	});

	it('needs a resource that opts in, and a boolean', async () => {
		await expect(jwtSetup({ clientCredentials: true })).rejects.toThrow(
			/needs a resource that opts in/,
		);
		await expect(
			jwtSetup({ clientCredentials: 'yes' as never, resources: openResources }),
		).rejects.toThrow(/must be a boolean/);
	});
});
