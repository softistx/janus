import { describe, expect, test } from 'bun:test';
import { clientId, issuer, rawOptions, setup, tokensOf } from '../test/flow';
import { createOidcProvider } from './create';
import { signIdToken } from './id-token/sign';
import type { OidcConfirmContext, OidcEndSessionContext } from './types';

const back = 'https://client.example.test/bye';
const fallback = 'https://id.example.test/signed-out';

function hooks(result: 'ended' | 'otherUser' = 'ended') {
	const ended: OidcEndSessionContext[] = [];
	const confirmed: OidcConfirmContext[] = [];
	return {
		ended,
		confirmed,
		options: {
			endSession: async (ctx: OidcEndSessionContext) => {
				ended.push(ctx);
				return result;
			},
			confirm: (ctx: OidcConfirmContext) => {
				confirmed.push(ctx);
				return new Response('confirm', { status: 200 });
			},
			defaultRedirect: fallback,
		},
	};
}

async function ready(result: 'ended' | 'otherUser' = 'ended') {
	const h = hooks(result);
	const env = await setup({ endSession: h.options });
	await env.store.upsertClient({
		id: clientId,
		name: 'Example client',
		redirectUris: ['https://client.example.test/callback'],
		source: 'registered',
		createdAt: new Date(),
		expiresAt: null,
		postLogoutRedirectUris: [back],
	});
	const tokens = await tokensOf(env);
	const idToken = tokens['id_token'] ?? '';
	const url = (params: Record<string, string>) =>
		`${env.provider.urls.endSession}?${new URLSearchParams(params)}`;
	const end = (request: Request) => {
		const handler = env.provider.endSession;
		if (handler === undefined) throw new Error('end-session not enabled');
		return handler(request);
	};
	return { ...env, ...h, idToken, url, end };
}

describe('end-session: discovery and wiring', () => {
	test('discovery advertises end_session_endpoint only when enabled', async () => {
		const on = await ready();
		const doc = (await (
			await on.provider.discovery(new Request(on.provider.urls.discovery))
		).json()) as Record<string, unknown>;
		expect(doc['end_session_endpoint']).toBe(`${issuer}/end-session`);
		const off = await setup();
		const none = (await (
			await off.provider.discovery(new Request(off.provider.urls.discovery))
		).json()) as Record<string, unknown>;
		expect(none['end_session_endpoint']).toBeUndefined();
		expect(off.provider.endSession).toBeUndefined();
		expect(off.provider.routes.map((r) => r.path)).not.toContain(
			'/end-session',
		);
	});

	test('routes serve GET and POST at the endpoint path', async () => {
		const env = await ready();
		const methods = env.provider.routes
			.filter((r) => r.path === '/end-session')
			.map((r) => r.method);
		expect(methods.sort()).toEqual(['GET', 'POST']);
	});

	test('a wiring mistake is a TypeError', () => {
		const h = hooks().options;
		const bad = (over: object) => () =>
			createOidcProvider(rawOptions(over as never));
		expect(bad({ endSession: { ...h, endSession: 'x' } })).toThrow(TypeError);
		expect(bad({ endSession: { ...h, confirm: undefined } })).toThrow(
			TypeError,
		);
		expect(bad({ endSession: { ...h, defaultRedirect: 'ftp://x' } })).toThrow(
			TypeError,
		);
		expect(bad({ endSession: { ...h, defaultRedirect: 3 } })).toThrow(
			TypeError,
		);
		expect(bad({ paths: { endSession: '/out' } })).toThrow(
			'createOidcProvider: paths.endSession needs the endSession option',
		);
	});
});

describe('end-session: the logout', () => {
	test('a valid hint ends the session and redirects with state', async () => {
		const env = await ready();
		const res = await env.end(
			new Request(
				env.url({
					id_token_hint: env.idToken,
					post_logout_redirect_uri: back,
					state: 's 1',
				}),
			),
		);
		expect(res.status).toBe(302);
		expect(res.headers.get('location')).toBe(`${back}?state=s+1`);
		expect(env.ended).toHaveLength(1);
		expect(env.ended[0]).toMatchObject({
			issuer,
			subject: env.user.id,
			clientId,
		});
		expect(env.confirmed).toHaveLength(0);
	});

	test('without a redirect URI it goes to the default page', async () => {
		const env = await ready();
		const res = await env.end(
			new Request(env.url({ id_token_hint: env.idToken })),
		);
		expect(res.headers.get('location')).toBe(fallback);
	});

	test('an expired hint is accepted', async () => {
		const env = await ready();
		const key = await env.keys.findCurrentKey(new Date());
		if (key === null) throw new Error('no key');
		const old = new Date(Date.now() - 86_400_000);
		const hint = await signIdToken(key, {
			iss: issuer,
			sub: env.user.id,
			aud: clientId,
			iat: new Date(old.getTime() - 3_600_000),
			exp: old,
			extra: {},
		});
		const res = await env.end(
			new Request(
				env.url({ id_token_hint: hint, post_logout_redirect_uri: back }),
			),
		);
		expect(res.status).toBe(302);
		expect(env.ended).toHaveLength(1);
	});

	test('client_id alone, with a hint of that audience', async () => {
		const env = await ready();
		const res = await env.end(
			new Request(
				env.url({
					id_token_hint: env.idToken,
					client_id: clientId,
					post_logout_redirect_uri: back,
				}),
			),
		);
		expect(res.status).toBe(302);
	});

	test('a hint for another audience than client_id goes to confirm', async () => {
		const env = await ready();
		const res = await env.end(
			new Request(env.url({ id_token_hint: env.idToken, client_id: 'other' })),
		);
		expect(res.status).toBe(200);
		expect(env.ended).toHaveLength(0);
		expect(env.confirmed[0]?.reason).toBe('invalidHint');
	});

	test('a missing hint goes to confirm with the target and hints', async () => {
		const env = await ready();
		const res = await env.end(
			new Request(
				env.url({
					client_id: clientId,
					post_logout_redirect_uri: back,
					logout_hint: 'ada@example.test',
					ui_locales: 'fr',
				}),
			),
		);
		expect(res.status).toBe(200);
		expect(env.ended).toHaveLength(0);
		expect(env.confirmed[0]).toMatchObject({
			reason: 'missingHint',
			subject: null,
			clientId,
			redirectTo: back,
			logoutHint: 'ada@example.test',
			uiLocales: 'fr',
		});
	});

	test('a forged hint goes to confirm as invalidHint', async () => {
		const env = await ready();
		const forged = `${env.idToken.slice(0, -4)}AAAA`;
		const res = await env.end(new Request(env.url({ id_token_hint: forged })));
		expect(res.status).toBe(200);
		expect(env.confirmed[0]?.reason).toBe('invalidHint');
		expect(env.ended).toHaveLength(0);
	});

	test('a session of another user goes to confirm', async () => {
		const env = await ready('otherUser');
		const res = await env.end(
			new Request(env.url({ id_token_hint: env.idToken })),
		);
		expect(res.status).toBe(200);
		expect(env.ended).toHaveLength(1);
		expect(env.confirmed[0]).toMatchObject({
			reason: 'otherUser',
			subject: env.user.id,
		});
	});

	test('POST reads a form body', async () => {
		const env = await ready();
		const res = await env.end(
			new Request(env.provider.urls.endSession ?? '', {
				method: 'POST',
				headers: { 'content-type': 'application/x-www-form-urlencoded' },
				body: new URLSearchParams({
					id_token_hint: env.idToken,
					post_logout_redirect_uri: back,
				}),
			}),
		);
		expect(res.status).toBe(302);
		const json = await env.end(
			new Request(env.provider.urls.endSession ?? '', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: '{}',
			}),
		);
		expect(json.status).toBe(400);
	});

	test('other methods are 405', async () => {
		const env = await ready();
		const res = await env.end(
			new Request(env.provider.urls.endSession ?? '', { method: 'DELETE' }),
		);
		expect(res.status).toBe(405);
	});
});

describe('end-session: refusals', () => {
	test('an unregistered redirect URI: 400, no redirect, nothing ended', async () => {
		const env = await ready();
		const res = await env.end(
			new Request(
				env.url({
					id_token_hint: env.idToken,
					post_logout_redirect_uri: `${back}/`,
				}),
			),
		);
		expect(res.status).toBe(400);
		expect(res.headers.get('location')).toBeNull();
		expect(await res.json()).toEqual({
			error: 'invalid_request',
			error_description:
				'post_logout_redirect_uri is not registered for this client: no redirect is made',
		});
		expect(env.ended).toHaveLength(0);
		expect(env.confirmed).toHaveLength(0);
	});

	test('a redirect URI with no identifiable client: 400', async () => {
		const env = await ready();
		const res = await env.end(
			new Request(env.url({ post_logout_redirect_uri: back })),
		);
		expect(res.status).toBe(400);
		expect(env.confirmed).toHaveLength(0);
	});

	test('a repeated parameter: 400', async () => {
		const env = await ready();
		const res = await env.end(
			new Request(
				`${env.provider.urls.endSession}?state=a&state=b&id_token_hint=${env.idToken}`,
			),
		);
		expect(res.status).toBe(400);
		expect(env.ended).toHaveLength(0);
	});
});
