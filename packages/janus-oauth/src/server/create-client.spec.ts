import { describe, expect, it } from 'bun:test';
import { setup } from '../../test/flow';
import { hashOAuthSecret } from '../secrets';

describe('creating a confidential client', () => {
	it('createClient accepts the device grant URN in grantTypes', async () => {
		const { oauth, store } = setup();
		const created = await oauth.createClient({
			name: 'TV',
			redirectUris: ['https://tv.example.test/cb'],
			grantTypes: ['urn:ietf:params:oauth:grant-type:device_code'],
		});
		expect((await store.findClient(created.client.id))?.grantTypes).toEqual([
			'urn:ietf:params:oauth:grant-type:device_code',
		]);
	});

	it('createClient carries requirePushedAuthorizationRequests, and refuses a non-boolean', async () => {
		const { oauth, store } = setup();
		for (const flag of [true, false]) {
			const created = await oauth.createClient({
				name: 'Strict',
				redirectUris: ['https://strict.example.test/cb'],
				requirePushedAuthorizationRequests: flag,
			});
			expect(
				(await store.findClient(created.client.id))
					?.requirePushedAuthorizationRequests,
			).toBe(flag);
		}
		const plain = await oauth.createClient({
			name: 'Plain',
			redirectUris: ['https://plain.example.test/cb'],
		});
		expect(
			(await store.findClient(plain.client.id))
				?.requirePushedAuthorizationRequests,
		).toBeUndefined();
		let caught: unknown;
		try {
			await oauth.createClient({
				name: 'Bad',
				redirectUris: ['https://bad.example.test/cb'],
				requirePushedAuthorizationRequests: 'yes' as unknown as boolean,
			});
		} catch (error) {
			caught = error;
		}
		expect(caught).toBeInstanceOf(TypeError);
	});

	it('createClient accepts no redirect URI for a client without authorization_code, and still needs one otherwise', async () => {
		const { oauth, store } = setup();
		const urn = 'urn:ietf:params:oauth:grant-type:device_code';
		const created = await oauth.createClient({
			name: 'TV',
			redirectUris: [],
			grantTypes: [urn],
		});
		expect((await store.findClient(created.client.id))?.redirectUris).toEqual(
			[],
		);
		for (const grantTypes of [
			undefined,
			[urn, 'authorization_code'] as const,
		]) {
			let caught: unknown;
			try {
				await oauth.createClient({
					name: 'TV',
					redirectUris: [],
					...(grantTypes ? { grantTypes } : {}),
				});
			} catch (error) {
				caught = error;
			}
			expect(caught).toBeInstanceOf(TypeError);
			expect((caught as Error).message).toContain(
				'redirectUris needs at least one URI',
			);
		}
	});

	it('createClient answers the plain secret once and stores only its hash', async () => {
		const { oauth, store } = setup();
		const created = await oauth.createClient({
			name: 'Back office',
			redirectUris: ['https://office.example.test/cb'],
			tokenEndpointAuthMethod: 'client_secret_basic',
		});
		const secret = created.clientSecret;
		expect(secret).toBeString();
		const stored = await store.findClient(created.client.id);
		expect(stored?.secretHash).toBe(hashOAuthSecret(secret ?? ''));
		expect(JSON.stringify(stored)).not.toContain(secret ?? 'unreachable');
		expect(JSON.stringify(created.client)).not.toContain('secretHash');
		expect(
			await oauth.authenticateClient(
				{},
				{
					clientId: created.client.id,
					clientSecret: secret ?? '',
				},
			),
		).toMatchObject({ id: created.client.id });
	});

	it('createClient makes a public client by default, with no secret', async () => {
		const { oauth, store } = setup();
		const created = await oauth.createClient({
			name: 'App',
			redirectUris: ['https://app.example.test/cb'],
		});
		expect(created.clientSecret).toBeNull();
		expect(created.client.tokenEndpointAuthMethod).toBe('none');
		expect(await store.findClient(created.client.id)).not.toHaveProperty(
			'secretHash',
		);
	});

	it('createClient refuses a name or redirect URIs the rules refuse, with a TypeError', async () => {
		const { oauth } = setup();
		const uris = ['https://a.example.test/cb'];
		for (const bad of [
			{ name: '', redirectUris: uris },
			{ name: 'x\u0007', redirectUris: uris },
			{ name: 'App', redirectUris: [] },
			{ name: 'App', redirectUris: ['http://evil.example.test/cb'] },
			{
				name: 'App',
				redirectUris: uris,
				tokenEndpointAuthMethod: 'private_key_jwt' as never,
			},
		]) {
			await expect(oauth.createClient(bad)).rejects.toThrow(TypeError);
		}
	});

	it('dynamic registration answers client_secret once, and never again', async () => {
		const { oauth, store } = setup({ registration: { dynamic: 'open' } });
		const registered = await oauth.registerClient({
			redirect_uris: ['https://app.example.test/cb'],
			token_endpoint_auth_method: 'client_secret_basic',
		});
		expect(registered.token_endpoint_auth_method).toBe('client_secret_basic');
		expect(registered.client_secret_expires_at).toBe(0);
		const stored = await store.findClient(registered.client_id);
		expect(stored).toMatchObject({
			tokenEndpointAuthMethod: 'client_secret_basic',
			secretHash: hashOAuthSecret(registered.client_secret ?? ''),
		});
		expect(JSON.stringify(stored)).not.toContain(
			registered.client_secret ?? 'x',
		);
		const publicOne = await oauth.registerClient({
			redirect_uris: ['https://app.example.test/cb'],
		});
		expect(publicOne).not.toHaveProperty('client_secret');
	});
});
