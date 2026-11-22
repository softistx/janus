import { describe, expect, test } from 'bun:test';
import {
	createOAuthIssuers,
	type OAuthServerOptions,
} from '@softistx/janus-oauth';
import { decodeJwt } from 'jose';
import {
	ada,
	clientId,
	codeOf,
	query,
	rawOptions,
	resource,
	scopes,
	serverOptions,
	type Tenant,
	tenant,
} from '../test/flow';
import { createOidcProvider } from './create';
import { at, hosts, issuerOf } from './issuers.fixtures';
import type { OidcProviderOptions } from './types';

type Name = keyof typeof hosts;

/** Tenant a releases `department` through `team`; tenant b releases `department` and `cost_center` through `org`. */
const declared: Record<string, Record<string, string[]>> = {
	[issuerOf('a')]: { team: ['department'] },
	[issuerOf('b')]: { org: ['department', 'cost_center'] },
};

const claims = () => ({ department: 'sales', cost_center: '42' });

async function wired(options: Partial<OidcProviderOptions>) {
	const oidc = createOidcProvider(rawOptions({ claims, ...options }));
	const tenants = { a: await tenant(), b: await tenant('EdDSA') } as Record<
		Name,
		Tenant
	>;
	const issuers = createOAuthIssuers<{
		issuer: string;
		version: string;
		name: Name;
	}>({
		resolve: (request) => {
			const host = request.headers.get('host');
			const name = host === hosts.a ? 'a' : host === hosts.b ? 'b' : null;
			return name === null
				? null
				: { issuer: issuerOf(name), version: '1', name };
		},
		build: ({ name }): OAuthServerOptions =>
			serverOptions(tenants[name], oidc, {
				issuer: issuerOf(name),
				resources: { [resource]: { scopes: [...scopes, 'team', 'org'] } },
			}),
		endpoints: { consentUrl: '/consent' },
	});
	const handlers = oidc.issuers(issuers, { resource });

	async function signIn(name: Name, scope: string) {
		const user = await tenants[name].auth.create(ada);
		const server = await issuers.serverFor(at(name, '/'));
		if (server === null) throw new Error('no server');
		const { requestId } = await server.authorize(query({ scope }));
		const { redirectTo } = await server.approve(user, requestId);
		const tokens = await server.exchange({
			grant_type: 'authorization_code',
			code: codeOf(redirectTo),
			redirect_uri: 'https://client.example.test/callback',
			client_id: clientId,
			code_verifier: 'v'.repeat(64),
		});
		return tokens;
	}

	async function userinfo(name: Name, scope: string) {
		const tokens = await signIn(name, scope);
		const response = await handlers.handle(
			at(name, '/userinfo', {
				headers: { authorization: `Bearer ${tokens['access_token']}` },
			}),
		);
		const { sub: _sub, ...released } = (await response?.json()) ?? {};
		return released;
	}

	async function claimsSupported(name: Name) {
		const response = await handlers.handle(
			at(name, '/.well-known/openid-configuration'),
		);
		const doc = (await response?.json()) as { claims_supported: string[] };
		return doc.claims_supported;
	}

	return { signIn, userinfo, claimsSupported };
}

describe('scopeClaims as a function of the issuer', () => {
	const perIssuer = ({ issuer }: { issuer: string }) => declared[issuer] ?? {};

	test('userinfo releases the claims of the issuer the request went through', async () => {
		const env = await wired({ scopeClaims: perIssuer });
		expect(await env.userinfo('a', 'openid team')).toEqual({
			department: 'sales',
		});
		expect(await env.userinfo('b', 'openid org')).toEqual({
			department: 'sales',
			cost_center: '42',
		});
	});

	test("another issuer's scope releases nothing", async () => {
		const env = await wired({ scopeClaims: perIssuer });
		expect(await env.userinfo('a', 'openid org')).toEqual({});
	});

	test('the ID Token carries the issuer own table', async () => {
		const env = await wired({
			scopeClaims: perIssuer,
			idToken: { includeClaims: true },
		});
		const a = decodeJwt(
			String((await env.signIn('a', 'openid team'))['id_token']),
		);
		expect(a['department']).toBe('sales');
		expect(a['cost_center']).toBeUndefined();
		const b = decodeJwt(
			String((await env.signIn('b', 'openid org'))['id_token']),
		);
		expect(b['cost_center']).toBe('42');
	});

	test('claims_supported lists the issuer own claims, beside the standard ones', async () => {
		const env = await wired({ scopeClaims: perIssuer });
		const a = await env.claimsSupported('a');
		expect(a).toContain('department');
		expect(a).not.toContain('cost_center');
		expect(a).toContain('email');
		expect(await env.claimsSupported('b')).toContain('cost_center');
	});

	test('an async function is awaited', async () => {
		const env = await wired({
			scopeClaims: async ({ issuer }) => {
				await Promise.resolve();
				return declared[issuer] ?? {};
			},
		});
		expect(await env.userinfo('a', 'openid team')).toEqual({
			department: 'sales',
		});
		expect(await env.claimsSupported('b')).toContain('cost_center');
	});

	test('a result that is not a table of claim names rejects the request', async () => {
		const env = await wired({
			scopeClaims: () => ({ team: 'department' }) as never,
		});
		await expect(env.userinfo('a', 'openid team')).rejects.toThrow(
			'scopeClaims.team must be a list of claim names',
		);
	});

	test.each([
		['undefined', undefined],
		['null', null],
		['an array', ['team']],
		['a number', 3],
	])('a function answering %s rejects the request', async (_label, value) => {
		const env = await wired({ scopeClaims: () => value as never });
		await expect(env.userinfo('a', 'openid team')).rejects.toThrow(
			'scopeClaims must return a table of claim names per scope',
		);
	});

	test('a function that rejects with its own error rejects userinfo with it', async () => {
		const boom = new Error('directory down');
		const env = await wired({
			scopeClaims: () => {
				throw boom;
			},
		});
		await expect(env.userinfo('a', 'openid team')).rejects.toBe(boom);
	});

	test('a function that rejects rejects the token request when the ID Token carries claims', async () => {
		const boom = new Error('directory down');
		const env = await wired({
			scopeClaims: () => Promise.reject(boom),
			idToken: { includeClaims: true },
		});
		await expect(env.signIn('a', 'openid team')).rejects.toBe(boom);
	});

	test('the static table keeps working for every issuer', async () => {
		const env = await wired({ scopeClaims: { team: ['department'] } });
		expect(await env.userinfo('a', 'openid team')).toEqual({
			department: 'sales',
		});
		expect(await env.userinfo('b', 'openid team')).toEqual({
			department: 'sales',
		});
	});
});
