import { describe, expect, test } from 'bun:test';
import {
	createOAuthIssuers,
	createOAuthServer,
	type OAuthServerOptions,
} from '@softistx/janus-oauth';
import {
	ada,
	clientId,
	codeOf,
	query,
	rawOptions,
	resource,
	serverOptions,
	type Tenant,
	tenant,
} from '../test/flow';
import { createOidcProvider } from './create';
import { at, hosts, issuerOf } from './issuers.fixtures';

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
