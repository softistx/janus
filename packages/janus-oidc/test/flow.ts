/**
 * The specs' shared setup: a real `janus()` with one user, a memory OAuth
 * store, JWT access tokens signed by memory signing keys, one public client,
 * and the OIDC provider wired the documented way. Specs only.
 */

import { createMemoryStores, janus, scryptHasher } from '@softistx/janus';
import {
	createMemoryOAuthStore,
	createMemorySigningKeys,
	createOAuthEndpoints,
	createOAuthServer,
	type OAuthServerOptions,
	rotateSigningKeys,
	type SigningAlg,
	s256Challenge,
} from '@softistx/janus-oauth';
import { createLocalJWKSet } from 'jose';
import { z } from 'zod';
import { createOidcProvider } from '../src/create';
import type { OidcProviderOptions } from '../src/types';

export const issuer = 'https://id.example.test';
export const resource = 'https://api.example.test/mcp';
export const redirectUri = 'https://client.example.test/callback';
export const clientId = 'client-1';
export const verifier = 'v'.repeat(64);
export const ada = { email: 'ada@example.test', name: 'Ada Lovelace' };
export const scopes = [
	'openid',
	'profile',
	'email',
	'phone',
	'address',
	'read',
];

/** Everything a directory would know about Ada: the provider releases only what the scopes allow. */
export const everything = {
	name: 'Ada Lovelace',
	given_name: 'Ada',
	family_name: 'Lovelace',
	email: 'ada@example.test',
	email_verified: true,
	phone_number: '+15550100',
	address: { country: 'GB' },
	roles: ['admin'],
};

export const hasClaims = (_user: { id: string }) => everything;

export function rawOptions(over: Partial<OidcProviderOptions> = {}) {
	return { claims: hasClaims, ...over } satisfies OidcProviderOptions;
}

export async function newKeys(alg: SigningAlg = 'ES256') {
	const keys = createMemorySigningKeys();
	await rotateSigningKeys(keys, {
		now: new Date(),
		lead: '1h',
		retireAfter: '2h',
		alg,
	});
	return keys;
}

const auth = () =>
	janus({
		user: z.strictObject({ email: z.email(), name: z.string() }),
		password: { login: 'email' },
		store: createMemoryStores(),
		hasher: scryptHasher({ cost: 10 }),
	});

export interface Tenant {
	readonly auth: ReturnType<typeof auth>;
	readonly store: ReturnType<typeof createMemoryOAuthStore>;
	readonly keys: Awaited<ReturnType<typeof newKeys>>;
}

/** One issuer's own auth, store and keys, with its client registered. */
export async function tenant(alg: SigningAlg = 'ES256'): Promise<Tenant> {
	const store = createMemoryOAuthStore();
	await store.upsertClient({
		id: clientId,
		name: 'Example client',
		redirectUris: [redirectUri],
		source: 'registered',
		createdAt: new Date(),
		expiresAt: null,
	});
	return { auth: auth(), store, keys: await newKeys(alg) };
}

/** The server options of one issuer, with the provider's hook and the extras a spec adds. */
export function serverOptions(
	t: Tenant,
	oidc: ReturnType<typeof createOidcProvider>,
	over: { readonly issuer?: string } & Partial<OAuthServerOptions> = {},
): OAuthServerOptions {
	const at = over.issuer ?? issuer;
	return {
		auth: t.auth,
		store: t.store,
		issuer: at,
		resources: { [resource]: { scopes } },
		defaultResource: resource,
		accessTokens: { format: 'jwt', keys: t.keys },
		tokenResponse: oidc.tokenResponse({ issuer: at, keys: t.keys }),
		...over,
	};
}

/** One issuer wired end to end. */
export async function setup(
	over: Partial<OidcProviderOptions> = {},
	alg: SigningAlg = 'ES256',
	server: Partial<OAuthServerOptions> = {},
) {
	const oidc = createOidcProvider(rawOptions(over));
	const t = await tenant(alg);
	const oauth = createOAuthServer(serverOptions(t, oidc, server));
	const endpoints = createOAuthEndpoints(oauth, { consentUrl: '/consent' });
	const provider = oidc.endpoints(oauth, endpoints, { resource });
	const user = await t.auth.create(ada);
	return { ...t, oidc, oauth, endpoints, provider, user };
}

export const payment = {
	type: 'payment',
	amount: 12.5,
	currency: 'EUR',
} as const;

/** One issuer whose resource declares the `payment` detail type (RFC 9396) and whose client opted in to it. */
export async function detailsSetup() {
	const env = await setup({}, 'ES256', {
		resources: {
			[resource]: {
				scopes,
				authorizationDetails: {
					payment: {
						schema: z.strictObject({
							type: z.literal('payment'),
							amount: z.number(),
							currency: z.string(),
						}),
					},
				},
			},
		},
	});
	await env.store.upsertClient({
		id: clientId,
		name: 'Example client',
		redirectUris: [redirectUri],
		source: 'registered',
		createdAt: new Date(),
		expiresAt: null,
		authorizationDetailsTypes: ['payment'],
	});
	return env;
}

export const challenge = s256Challenge(verifier);

/** An `/authorize` query that is valid for an OpenID request. */
export function query(
	over: Readonly<Record<string, string | undefined>> = {},
): Record<string, string | undefined> {
	return {
		response_type: 'code',
		client_id: clientId,
		redirect_uri: redirectUri,
		scope: 'openid profile email',
		state: 'xyz',
		nonce: 'n-0S6_WzA2Mj',
		code_challenge: challenge,
		code_challenge_method: 'S256',
		...over,
	};
}

export function codeOf(redirectTo: string): string {
	const code = new URL(redirectTo).searchParams.get('code');
	if (code === null) throw new Error(`no code in ${redirectTo}`);
	return code;
}

/** The token endpoint's Response for an authorization code, through the real handler. */
export function tokenRequest(
	endpoints: { token: (r: Request) => Promise<Response> },
	code: string,
): Promise<Response> {
	return endpoints.token(
		new Request('https://id.example.test/token', {
			method: 'POST',
			headers: { 'content-type': 'application/x-www-form-urlencoded' },
			body: new URLSearchParams({
				grant_type: 'authorization_code',
				code,
				redirect_uri: redirectUri,
				client_id: clientId,
				code_verifier: verifier,
			}),
		}),
	);
}

type Env = Pick<
	Awaited<ReturnType<typeof setup>>,
	'oauth' | 'endpoints' | 'user'
>;

/** Authorize, approve, exchange: the token endpoint's Response, still unread. */
export async function authorizationCodeFlow(
	env: Env,
	over: Readonly<Record<string, string | undefined>> = {},
	approval: Parameters<Env['oauth']['approve']>[2] = {},
): Promise<Response> {
	const { requestId } = await env.oauth.authorize(query(over));
	const { redirectTo } = await env.oauth.approve(env.user, requestId, approval);
	return tokenRequest(env.endpoints, codeOf(redirectTo));
}

/** The token answer, parsed, of a flow that succeeded. */
export async function tokensOf(
	env: Env,
	over: Readonly<Record<string, string | undefined>> = {},
	approval: Parameters<Env['oauth']['approve']>[2] = {},
): Promise<Record<string, string>> {
	const response = await authorizationCodeFlow(env, over, approval);
	if (!response.ok)
		throw new Error(`token endpoint answered ${response.status}`);
	return (await response.json()) as Record<string, string>;
}

export const bearer = (token: string, method = 'GET'): Request =>
	new Request('https://id.example.test/userinfo', {
		method,
		headers: { authorization: `Bearer ${token}` },
	});

/** The server's published keys as a verifier jose accepts. */
export async function localJwks(oauth: Env['oauth']) {
	const published = (await oauth.jwks?.()) ?? { keys: [] };
	return createLocalJWKSet({ keys: published.keys.map((key) => ({ ...key })) });
}
