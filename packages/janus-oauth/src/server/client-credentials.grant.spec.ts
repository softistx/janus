import { describe, expect, it } from 'bun:test';
import { decodeJwt } from 'jose';
import {
	bearer,
	clientId,
	confidentialId,
	issuer,
	otherResource,
	refused,
	resource,
} from '../../test/flow';
import { jwtSetup } from '../jwt/jwt.fixtures';
import type { AccessTokenClaimsContext } from '../jwt/sign';
import { CLIENT_CREDENTIALS_GRANT, TOKEN_EXCHANGE_GRANT } from '../store/types';
import {
	closedResource,
	creds,
	granted,
	request,
} from './client-credentials.fixtures';
import type { OAuthEvent } from './events';

describe('client_credentials grant', () => {
	it('issues a JWT whose subject is the client, with no refresh or id token', async () => {
		const env = await granted();
		const tokens = await env.oauth.exchange(request(), creds);
		expect(tokens.token_type).toBe('Bearer');
		expect(tokens).not.toHaveProperty('refresh_token');
		expect(tokens).not.toHaveProperty('id_token');
		expect(tokens.scope).toBe('read');
		const claims = decodeJwt(tokens.access_token);
		expect(claims).toMatchObject({
			iss: issuer,
			sub: confidentialId,
			client_id: confidentialId,
			aud: resource,
			scope: 'read',
		});
	});

	it('is refused unless the server enables it', async () => {
		const env = await granted();
		const off = (await jwtSetup()).oauth;
		expect(await refused(off.exchange(request(), creds))).toMatchObject({
			code: 'unsupported_grant_type',
		});
		expect(env.oauth.clientCredentials).toBe(true);
	});

	it('refuses a public client', async () => {
		const env = await granted();
		expect(
			await refused(env.oauth.exchange(request({ client_id: clientId }))),
		).toMatchObject({ code: 'invalid_client' });
	});

	it('refuses a wrong secret', async () => {
		const env = await granted();
		expect(
			await refused(
				env.oauth.exchange(request(), { ...creds, clientSecret: 'nope' }),
			),
		).toMatchObject({ code: 'invalid_client' });
	});

	it('refuses a client that does not list the grant', async () => {
		for (const grantTypes of [null, ['authorization_code']]) {
			const env = await granted({ grantTypes });
			expect(await refused(env.oauth.exchange(request(), creds))).toMatchObject(
				{ code: 'unauthorized_client' },
			);
		}
	});

	it('narrows the scopes to the client allowed ones, and refuses unknown or empty', async () => {
		const env = await granted({ allowedScopes: ['read'] });
		const ok = await env.oauth.exchange(
			request({ scope: 'read write' }),
			creds,
		);
		expect(ok.scope).toBe('read');
		expect(
			await refused(env.oauth.exchange(request({ scope: 'admin' }), creds)),
		).toMatchObject({ code: 'invalid_scope' });
		expect(
			await refused(env.oauth.exchange(request({ scope: 'write' }), creds)),
		).toMatchObject({ code: 'invalid_scope' });
	});

	it('uses the default scopes, and refuses when there is none', async () => {
		const env = await granted({
			defaultScopes: ['read', 'write'],
		});
		expect((await env.oauth.exchange(request(), creds)).scope).toBe(
			'read write',
		);
		const none = await granted({ defaultScopes: [] });
		expect(await refused(none.oauth.exchange(request(), creds))).toMatchObject({
			code: 'invalid_scope',
		});
	});

	it('sets the audience from resource, and refuses an unknown one', async () => {
		const env = await granted();
		const tokens = await env.oauth.exchange(
			request({ resource: otherResource }),
			creds,
		);
		expect(decodeJwt(tokens.access_token).aud).toBe(otherResource);
		expect(
			await refused(
				env.oauth.exchange(
					request({ resource: 'https://nowhere.example.test' }),
					creds,
				),
			),
		).toMatchObject({ code: 'invalid_target' });
	});

	it('shows hooks and events a client-only subject', async () => {
		const seen: OAuthEvent[] = [];
		const contexts: AccessTokenClaimsContext[] = [];
		const env = await granted({
			events: (e) => void seen.push(e),
			claims: (c) => {
				contexts.push(c);
				return {};
			},
		});
		await env.oauth.exchange(request(), creds);
		expect(contexts[0]?.subjectType).toBe('client');
		expect(seen.at(-1)).toMatchObject({
			type: 'oauth.token.issued',
			clientId: confidentialId,
		});
		expect(seen.at(-1)).not.toHaveProperty('userId');
	});

	it('is authenticated and introspected as the client', async () => {
		const env = await granted();
		const { access_token } = await env.oauth.exchange(request(), creds);
		expect(
			await env.oauth.authenticate(bearer(access_token), {
				resource,
				clientCredentials: true,
			}),
		).toMatchObject({ subjectType: 'client', clientId: confidentialId });
		expect(await env.oauth.introspect({ token: access_token })).toMatchObject({
			active: true,
			sub: confidentialId,
		});
	});

	it('is revoked like any token', async () => {
		const env = await granted();
		const { access_token } = await env.oauth.exchange(request(), creds);
		await env.oauth.revoke({ token: access_token }, creds);
		expect(await env.oauth.introspect({ token: access_token })).toEqual({
			active: false,
		});
	});

	it('refuses authorization_details', async () => {
		const env = await granted();
		expect(
			await refused(
				env.oauth.exchange(request({ authorization_details: '[]' }), creds),
			),
		).toMatchObject({ code: 'invalid_request' });
	});
});

describe('client_credentials grant: resources that opt in', () => {
	it('is invalid_target for a resource that did not opt in', async () => {
		const env = await granted();
		expect(
			await refused(
				env.oauth.exchange(request({ resource: closedResource }), creds),
			),
		).toMatchObject({ code: 'invalid_target' });
	});

	it('is invalid_target when the default resource did not opt in', async () => {
		const env = await granted({ server: { defaultResource: closedResource } });
		expect(await refused(env.oauth.exchange(request(), creds))).toMatchObject({
			code: 'invalid_target',
		});
		expect(
			(await env.oauth.exchange(request({ resource }), creds)).token_type,
		).toBe('Bearer');
	});
});

describe('client_credentials grant: a client that changes or goes away', () => {
	it('is unauthorized_client, and nothing lives on, when the client is deleted mid-request', async () => {
		const env = await granted();
		const upsertGrant = env.store.upsertGrant.bind(env.store);
		const stored: string[] = [];
		const insert = env.store.insertAccessToken.bind(env.store);
		env.store.insertAccessToken = async (record) => {
			stored.push(record.tokenHash);
			return insert(record);
		};
		env.store.upsertGrant = async (record) => {
			const grant = await upsertGrant(record);
			await env.store.deleteClient(confidentialId);
			return grant;
		};
		expect(await refused(env.oauth.exchange(request(), creds))).toMatchObject({
			code: 'unauthorized_client',
		});
		const [hash] = stored;
		expect(hash).toBeString();
		const record = await env.store.findAccessToken(hash as string);
		expect(record?.revokedAt).toBeInstanceOf(Date);
	});

	it('inactivates a token whose client is deleted', async () => {
		const env = await granted();
		const { access_token } = await env.oauth.exchange(request(), creds);
		await env.store.deleteClient(confidentialId);
		expect(await env.oauth.introspect({ token: access_token })).toEqual({
			active: false,
		});
		expect(
			await env.oauth.authenticate(bearer(access_token), {
				resource,
				clientCredentials: true,
			}),
		).toBeNull();
	});

	it('inactivates a token whose client dropped the grant, or no longer allows its scopes', async () => {
		for (const change of [
			{ grantTypes: ['authorization_code'] as never },
			{ allowedScopes: [] },
		]) {
			const env = await granted();
			const { access_token } = await env.oauth.exchange(request(), creds);
			const client = await env.store.findClient(confidentialId);
			if (client === null) throw new Error('fixture client missing');
			await env.store.upsertClient({ ...client, ...change });
			expect(await env.oauth.introspect({ token: access_token })).toEqual({
				active: false,
			});
			expect(
				await env.oauth.authenticate(bearer(access_token), {
					resource,
					clientCredentials: true,
				}),
			).toBeNull();
		}
	});

	it('revoking the grant closes its tokens but does not cut the client off: its next request reopens it', async () => {
		const env = await granted();
		const first = await env.oauth.exchange(request(), creds);
		await env.oauth.grants.revokeForClient(confidentialId);
		expect(await env.oauth.introspect({ token: first.access_token })).toEqual({
			active: false,
		});
		// Documented: revoking a client-only grant does not cut the client off.
		const again = await env.oauth.exchange(request(), creds);
		expect(
			await env.oauth.introspect({ token: again.access_token }),
		).toMatchObject({ active: true });
	});
});

describe('client_credentials grant: who may take the token', () => {
	it('is refused by authenticate without the opt-in, accepted with it', async () => {
		const env = await granted();
		const { access_token } = await env.oauth.exchange(request(), creds);
		expect(
			await env.oauth.authenticateRequest(bearer(access_token), { resource }),
		).toEqual({ refused: { scheme: 'Bearer', error: 'invalid_token' } });
		expect(
			await env.oauth.authenticate(bearer(access_token), { resource }),
		).toBeNull();
		const principal = await env.oauth.authenticate(bearer(access_token), {
			resource,
			clientCredentials: true,
		});
		expect(principal).toMatchObject({
			subjectType: 'client',
			clientId: confidentialId,
		});
		expect(principal).not.toHaveProperty('userId');
	});

	it('is refused as a subject token by the token exchange', async () => {
		const env = await granted({
			server: { tokenExchange: { policy: () => ({ mode: 'delegation' }) } },
		});
		const exchanger = await env.store.findClient(confidentialId);
		if (exchanger === null) throw new Error('fixture client missing');
		await env.store.upsertClient({
			...exchanger,
			grantTypes: [CLIENT_CREDENTIALS_GRANT, TOKEN_EXCHANGE_GRANT],
		});
		const { access_token } = await env.oauth.exchange(request(), creds);
		expect(
			await refused(
				env.oauth.exchange(
					{
						grant_type: TOKEN_EXCHANGE_GRANT,
						subject_token: access_token,
						subject_token_type: 'urn:ietf:params:oauth:token-type:access_token',
					},
					creds,
				),
			),
		).toMatchObject({ code: 'invalid_grant' });
	});
});
