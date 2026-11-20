import { describe, expect, it } from 'bun:test';
import { decodeJwt } from 'jose';
import {
	bearer,
	clientId,
	confidentialId,
	confidentialSecret,
	issuer,
	otherResource,
	refused,
	resource,
} from '../../test/flow';
import { get, wire } from '../http/endpoints.fixtures';
import { jwtSetup } from '../jwt/jwt.fixtures';
import type { AccessTokenClaimsContext } from '../jwt/sign';
import { CLIENT_CREDENTIALS_GRANT } from '../store/types';
import { dpopOf, dpopSetup, holder } from './dpop/endpoint-proof.fixtures';
import type { OAuthEvent } from './events';

const request = (extra: Record<string, string> = {}) => ({
	grant_type: CLIENT_CREDENTIALS_GRANT,
	...extra,
});
const creds = { clientId: confidentialId, clientSecret: confidentialSecret };

/** A JWT server with the grant on, and the confidential client allowed to use it. */
async function granted(
	options: {
		allowedScopes?: string[];
		defaultScopes?: string[];
		grantTypes?: string[] | null;
		events?: (e: OAuthEvent) => void;
		claims?: (c: AccessTokenClaimsContext) => Record<string, unknown>;
	} = {},
) {
	const env = await jwtSetup(
		{
			clientCredentials: true,
			defaultResource: resource,
			...(options.events === undefined ? {} : { events: options.events }),
		},
		'ES256',
		options.claims,
	);
	const client = await env.store.findClient(confidentialId);
	if (client === null) throw new Error('fixture client missing');
	await env.store.upsertClient({
		...client,
		...(options.grantTypes === null
			? {}
			: {
					grantTypes: (options.grantTypes ?? [
						CLIENT_CREDENTIALS_GRANT,
					]) as never,
				}),
		allowedScopes: options.allowedScopes ?? ['read', 'write'],
		defaultScopes: options.defaultScopes ?? ['read'],
	});
	return env;
}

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
			await env.oauth.authenticate(bearer(access_token), { resource }),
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

describe('client_credentials grant: DPoP', () => {
	async function bound(dpopBound: boolean) {
		const env = await dpopSetup({
			clientCredentials: true,
			defaultResource: resource,
		});
		const client = await env.store.findClient(confidentialId);
		if (client === null) throw new Error('fixture client missing');
		await env.store.upsertClient({
			...client,
			grantTypes: [CLIENT_CREDENTIALS_GRANT],
			allowedScopes: ['read'],
			defaultScopes: ['read'],
			...(dpopBound ? { dpopBoundAccessTokens: true } : {}),
		});
		return env;
	}

	it('binds the token to the proof key', async () => {
		const env = await bound(false);
		const key = await holder(env.clock.now());
		const tokens = await env.oauth.exchange(
			request(),
			creds,
			dpopOf(await key.sign()),
		);
		expect(tokens.token_type).toBe('DPoP');
		expect(
			await env.oauth.introspect({ token: tokens.access_token }),
		).toMatchObject({ cnf: { jkt: key.jkt } });
	});

	it('requires a proof from a client registered for DPoP-bound tokens', async () => {
		const env = await bound(true);
		expect(await refused(env.oauth.exchange(request(), creds))).toMatchObject({
			code: 'invalid_dpop_proof',
		});
		const key = await holder(env.clock.now());
		expect(
			(await env.oauth.exchange(request(), creds, dpopOf(await key.sign())))
				.token_type,
		).toBe('DPoP');
	});
});

describe('client_credentials: registration', () => {
	it('createClient validates the grant and the scope lists', async () => {
		const on = (await jwtSetup({ clientCredentials: true })).oauth;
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
			const { endpoints } = wire({ clientCredentials });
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
});
