import { describe, expect, test } from 'bun:test';
import {
	createOAuthIssuers,
	createOAuthServer,
	type OAuthServerOptions,
} from '@softistx/janus-oauth';
import { jwtVerify } from 'jose';
import {
	ada,
	clientId,
	codeOf,
	localJwks,
	query,
	rawOptions,
	resource,
	serverOptions,
	type Tenant,
	tenant,
} from '../test/flow';
import { createOidcProvider } from './create';

const hosts = { a: 'a.example.test', b: 'b.example.test' } as const;
const issuerOf = (name: keyof typeof hosts) => `https://${hosts[name]}`;
const at = (name: keyof typeof hosts, path: string, init?: RequestInit) =>
	new Request(`${issuerOf(name)}${path}`, {
		...init,
		headers: { host: hosts[name], ...init?.headers },
	});

async function wire() {
	const oidc = createOidcProvider(
		rawOptions({ claims: ({ id }) => ({ email: `${id}@example.test` }) }),
	);
	const tenants = { a: await tenant(), b: await tenant('EdDSA') } as Record<
		keyof typeof hosts,
		Tenant
	>;
	const issuers = createOAuthIssuers<{
		issuer: string;
		version: string;
		name: keyof typeof hosts;
	}>({
		resolve: (request) => {
			const host = request.headers.get('host');
			const name = host === hosts.a ? 'a' : host === hosts.b ? 'b' : null;
			return name === null
				? null
				: { issuer: issuerOf(name), version: '1', name };
		},
		build: ({ name }): OAuthServerOptions =>
			serverOptions(tenants[name], oidc, { issuer: issuerOf(name) }),
		endpoints: { consentUrl: '/consent' },
	});
	return {
		oidc,
		tenants,
		issuers,
		handlers: oidc.issuers(issuers, { resource }),
	};
}

describe('several issuers', () => {
	test('each issuer has its own discovery document, keys and algorithm', async () => {
		const { handlers } = await wire();
		const read = async (name: keyof typeof hosts) =>
			(await (
				await handlers.handle(at(name, '/.well-known/openid-configuration'))
			)?.json()) as Record<string, unknown>;
		const a = await read('a');
		const b = await read('b');
		expect(a).toMatchObject({
			issuer: issuerOf('a'),
			userinfo_endpoint: `${issuerOf('a')}/userinfo`,
			id_token_signing_alg_values_supported: ['ES256'],
		});
		expect(b).toMatchObject({
			issuer: issuerOf('b'),
			id_token_signing_alg_values_supported: ['EdDSA'],
		});
		expect(a['jwks_uri']).not.toBe(b['jwks_uri']);
	});

	test('an ID Token of one issuer verifies against its own JWKS only', async () => {
		const { issuers, tenants } = await wire();
		const user = await tenants.a.auth.create(ada);
		const server = await issuers.serverFor(at('a', '/'));
		if (server === null) throw new Error('no server');
		const { requestId } = await server.authorize(query());
		const { redirectTo } = await server.approve(user, requestId);
		const response = await issuers.handle(
			at('a', '/token', {
				method: 'POST',
				headers: { 'content-type': 'application/x-www-form-urlencoded' },
				body: new URLSearchParams({
					grant_type: 'authorization_code',
					code: codeOf(redirectTo),
					redirect_uri: 'https://client.example.test/callback',
					client_id: clientId,
					code_verifier: 'v'.repeat(64),
				}),
			}),
		);
		const tokens = (await response.json()) as Record<string, string>;
		const serverA = await issuers.serverFor(at('a', '/'));
		const serverB = await issuers.serverFor(at('b', '/'));
		if (serverA === null || serverB === null) throw new Error('no server');
		const own = await localJwks(serverA);
		const other = await localJwks(serverB);
		const { payload } = await jwtVerify(tokens['id_token'] ?? '', own, {
			issuer: issuerOf('a'),
			audience: clientId,
		});
		expect(payload.iss).toBe(issuerOf('a'));
		await expect(jwtVerify(tokens['id_token'] ?? '', other)).rejects.toThrow();
	});

	test('userinfo answers per issuer, and a token of one is no good at the other', async () => {
		const { issuers, tenants, handlers } = await wire();
		const user = await tenants.a.auth.create(ada);
		const server = await issuers.serverFor(at('a', '/'));
		if (server === null) throw new Error('no server');
		const { requestId } = await server.authorize(query());
		const { redirectTo } = await server.approve(user, requestId);
		const tokens = await server.exchange({
			grant_type: 'authorization_code',
			code: codeOf(redirectTo),
			redirect_uri: 'https://client.example.test/callback',
			client_id: clientId,
			code_verifier: 'v'.repeat(64),
		});
		const header = { authorization: `Bearer ${tokens['access_token']}` };
		const ok = await handlers.handle(at('a', '/userinfo', { headers: header }));
		expect(await ok?.json()).toEqual({
			sub: user.id,
			email: `${user.id}@example.test`,
		});
		const wrong = await handlers.handle(
			at('b', '/userinfo', { headers: header }),
		);
		expect(wrong?.status).toBe(401);
	});

	test('a request for another route, or for no issuer, is not answered', async () => {
		const { handlers } = await wire();
		expect(await handlers.handle(at('a', '/token'))).toBeNull();
		expect(
			await handlers.handle(
				new Request('https://unknown.example.test/userinfo', {
					headers: { host: 'unknown.example.test' },
				}),
			),
		).toBeNull();
	});

	test('an issuer whose server has no hook from this provider is a configuration error', async () => {
		const oidc = createOidcProvider(rawOptions());
		const t = await tenant();
		const issuers = createOAuthIssuers({
			resolve: () => ({ issuer: issuerOf('a'), version: '1' }),
			build: () => {
				const { tokenResponse: _hook, ...rest } = serverOptions(t, oidc, {
					issuer: issuerOf('a'),
				});
				return rest;
			},
			endpoints: { consentUrl: '/consent' },
		});
		const other = createOidcProvider(rawOptions());
		await expect(
			other.issuers(issuers, { resource }).handle(at('a', '/userinfo')),
		).rejects.toThrow(
			"no tokenResponse hook was made for this server's issuer",
		);
	});
});

describe('the issuer given to claims', () => {
	async function recorded(includeClaims: boolean) {
		const seen: { id: string; issuer: string; path: string }[] = [];
		const oidc = createOidcProvider(
			rawOptions({
				idToken: { includeClaims },
				claims: (user, _scopes, { issuer }) => {
					seen.push({ id: user.id, issuer, path: '' });
					return { email: `${user.id}@${new URL(issuer).host}` };
				},
			}),
		);
		const tenants = { a: await tenant(), b: await tenant('EdDSA') } as Record<
			keyof typeof hosts,
			Tenant
		>;
		const issuers = createOAuthIssuers<{
			issuer: string;
			version: string;
			name: keyof typeof hosts;
		}>({
			resolve: (request) => {
				const host = request.headers.get('host');
				const name = host === hosts.a ? 'a' : host === hosts.b ? 'b' : null;
				return name === null
					? null
					: { issuer: issuerOf(name), version: '1', name };
			},
			build: ({ name }): OAuthServerOptions =>
				serverOptions(tenants[name], oidc, { issuer: issuerOf(name) }),
			endpoints: { consentUrl: '/consent' },
		});
		return {
			seen,
			tenants,
			issuers,
			handlers: oidc.issuers(issuers, { resource }),
		};
	}

	async function tokensFor(
		env: Awaited<ReturnType<typeof recorded>>,
		name: keyof typeof hosts,
	) {
		const user = await env.tenants[name].auth.create(ada);
		const server = await env.issuers.serverFor(at(name, '/'));
		if (server === null) throw new Error('no server');
		const { requestId } = await server.authorize(query());
		const { redirectTo } = await server.approve(user, requestId);
		const tokens = await server.exchange({
			grant_type: 'authorization_code',
			code: codeOf(redirectTo),
			redirect_uri: 'https://client.example.test/callback',
			client_id: clientId,
			code_verifier: 'v'.repeat(64),
		});
		return { user, tokens };
	}

	test('userinfo passes the issuer the request came through', async () => {
		const env = await recorded(false);
		for (const name of ['a', 'b'] as const) {
			const { user, tokens } = await tokensFor(env, name);
			const response = await env.handlers.handle(
				at(name, '/userinfo', {
					headers: { authorization: `Bearer ${tokens['access_token']}` },
				}),
			);
			expect(await response?.json()).toEqual({
				sub: user.id,
				email: `${user.id}@${hosts[name]}`,
			});
			expect(env.seen.at(-1)?.issuer).toBe(issuerOf(name));
		}
	});

	test('the ID Token path passes the issuer of the server that signs it', async () => {
		const env = await recorded(true);
		for (const name of ['a', 'b'] as const) {
			await tokensFor(env, name);
			expect(env.seen.at(-1)?.issuer).toBe(issuerOf(name));
		}
		expect(env.seen.map((s) => s.issuer)).toEqual([
			issuerOf('a'),
			issuerOf('b'),
		]);
	});
});

describe('issuer mix-up', () => {
	test('a provider wired for another issuer than its server refuses to sign', async () => {
		const oidc = createOidcProvider(rawOptions());
		const t = await tenant();
		const oauth = createOAuthServer(
			serverOptions(t, oidc, {
				tokenResponse: oidc.tokenResponse({
					issuer: 'https://other.example.test',
					keys: t.keys,
				}),
			}),
		);
		const user = await t.auth.create(ada);
		const { requestId } = await oauth.authorize(query());
		const { redirectTo } = await oauth.approve(user, requestId);
		const failure = await oauth
			.exchange({
				grant_type: 'authorization_code',
				code: codeOf(redirectTo),
				redirect_uri: 'https://client.example.test/callback',
				client_id: clientId,
				code_verifier: 'v'.repeat(64),
			})
			.then(
				() => null,
				(error: unknown) => error,
			);
		expect(failure).toBeInstanceOf(TypeError);
		expect((failure as TypeError).message).toContain(
			"wired for another issuer than the OAuth server's",
		);
	});
});
