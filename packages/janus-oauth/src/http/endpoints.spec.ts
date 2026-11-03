import { describe, expect, it } from 'bun:test';
import { ada } from '../server/consent.fixtures';
import {
	challenge,
	clientId,
	codeOf,
	issuer,
	query,
	redirectUri,
	resource,
	setup,
	verifier,
} from '../server/flow.fixtures';
import { createOAuthEndpoints } from './endpoints';

function wire(overrides: Parameters<typeof setup>[0] = {}) {
	const env = setup({
		registration: { dynamic: 'open' },
		...overrides,
	});
	const errors: string[] = [];
	const endpoints = createOAuthEndpoints(env.oauth, {
		consentUrl: '/consent',
		onError: (error) => errors.push(`${error.code}: ${error.message}`),
	});
	return { ...env, endpoints, errors };
}

const form = (body: Record<string, string>, headers = {}) =>
	new Request(`${issuer}/token`, {
		method: 'POST',
		headers: {
			'content-type': 'application/x-www-form-urlencoded',
			...headers,
		},
		body: new URLSearchParams(body),
	});

const get = (path: string, params: Record<string, string | undefined> = {}) => {
	const url = new URL(path, issuer);
	for (const [k, v] of Object.entries(params)) {
		if (v !== undefined) url.searchParams.set(k, v);
	}
	return new Request(url);
};

async function approved(env: ReturnType<typeof wire>) {
	await env.ready;
	const user = await env.auth.create(ada);
	const { requestId } = await env.oauth.authorize(query());
	const { redirectTo } = await env.oauth.approve(user, requestId);
	return codeOf(redirectTo);
}

const codeBody = (code: string) => ({
	grant_type: 'authorization_code',
	code,
	redirect_uri: redirectUri,
	client_id: clientId,
	resource,
	code_verifier: verifier,
});

describe('metadata (RFC 8414)', () => {
	it('serves the document at the well-known path, with the issuer verbatim', async () => {
		const { endpoints } = wire();
		const response = await endpoints.metadata(
			get('/.well-known/oauth-authorization-server'),
		);
		expect(response.status).toBe(200);
		expect(response.headers.get('content-type')).toBe('application/json');
		expect(response.headers.get('access-control-allow-origin')).toBe('*');
		expect(await response.json()).toEqual({
			issuer,
			authorization_endpoint: `${issuer}/authorize`,
			token_endpoint: `${issuer}/token`,
			registration_endpoint: `${issuer}/register`,
			revocation_endpoint: `${issuer}/revoke`,
			scopes_supported: ['read', 'write'],
			response_types_supported: ['code'],
			response_modes_supported: ['query'],
			grant_types_supported: ['authorization_code', 'refresh_token'],
			token_endpoint_auth_methods_supported: ['none'],
			revocation_endpoint_auth_methods_supported: ['none'],
			code_challenge_methods_supported: ['S256'],
			authorization_response_iss_parameter_supported: true,
			client_id_metadata_document_supported: false,
		});
	});

	it('leaves registration_endpoint out when registration is off, and announces metadata documents', async () => {
		const { endpoints } = wire({
			registration: { metadataDocuments: true },
		});
		const body = (await (
			await endpoints.metadata(get('/.well-known/oauth-authorization-server'))
		).json()) as Record<string, unknown>;
		expect('registration_endpoint' in body).toBe(false);
		expect(body['client_id_metadata_document_supported']).toBe(true);
		expect(endpoints.register).toBeUndefined();
		expect(endpoints.routes.map((r) => r.path)).not.toContain('/register');
	});

	it('inserts a path issuer after the well-known prefix, and refuses any other path', async () => {
		const env = setup({ issuer: 'https://id.example.test/tenant-a' });
		const endpoints = createOAuthEndpoints(env.oauth, { consentUrl: '/c' });
		expect(endpoints.urls.metadata).toBe(
			'https://id.example.test/.well-known/oauth-authorization-server/tenant-a',
		);
		expect(endpoints.urls.token).toBe('https://id.example.test/tenant-a/token');
		const ok = await endpoints.metadata(new Request(endpoints.urls.metadata));
		expect(((await ok.json()) as { issuer: string }).issuer).toBe(
			'https://id.example.test/tenant-a',
		);
		for (const path of [
			'/.well-known/oauth-authorization-server',
			'/.well-known/oauth-authorization-server/tenant-b',
		]) {
			expect((await endpoints.metadata(get(path))).status).toBe(404);
		}
	});

	it('answers a method other than GET with 405 and Allow', async () => {
		const { endpoints } = wire();
		const response = await endpoints.metadata(
			new Request(`${issuer}/.well-known/oauth-authorization-server`, {
				method: 'POST',
			}),
		);
		expect(response.status).toBe(405);
		expect(response.headers.get('allow')).toBe('GET');
	});

	it('lists its routes with method and pathname', () => {
		const { endpoints } = wire();
		expect(endpoints.routes.map((r) => `${r.method} ${r.path}`)).toEqual([
			'GET /.well-known/oauth-authorization-server',
			'GET /authorize',
			'POST /token',
			'POST /revoke',
			'POST /register',
		]);
	});

	it('takes endpoint paths and absolute URLs, and refuses a bad one at wiring', () => {
		const env = setup();
		const endpoints = createOAuthEndpoints(env.oauth, {
			consentUrl: '/c',
			endpoints: {
				authorize: '/oauth/authorize',
				token: 'https://tok.example.test/t',
			},
		});
		expect(endpoints.urls.authorize).toBe(`${issuer}/oauth/authorize`);
		expect(endpoints.urls.token).toBe('https://tok.example.test/t');
		expect(() =>
			createOAuthEndpoints(env.oauth, {
				consentUrl: '/c',
				endpoints: { token: 'http://tok.example.test/t' },
			}),
		).toThrow(TypeError);
		expect(() => createOAuthEndpoints(env.oauth, { consentUrl: '' })).toThrow(
			TypeError,
		);
	});
});

describe('authorize', () => {
	it('redirects to the consent screen with request_id, no-store', async () => {
		const env = wire();
		await env.ready;
		const response = await env.endpoints.authorize(get('/authorize', query()));
		expect(response.status).toBe(302);
		expect(response.headers.get('cache-control')).toBe('no-store');
		const location = new URL(response.headers.get('location') ?? '', issuer);
		expect(location.pathname).toBe('/consent');
		const requestId = location.searchParams.get('request_id') ?? '';
		expect(await env.oauth.request(requestId)).not.toBeNull();
	});

	it('keeps the query of an absolute consentUrl', async () => {
		const env = setup();
		await env.ready;
		const endpoints = createOAuthEndpoints(env.oauth, {
			consentUrl: 'https://app.example.test/consent?lang=fr',
		});
		const response = await endpoints.authorize(get('/authorize', query()));
		const location = new URL(response.headers.get('location') ?? '');
		expect(location.origin).toBe('https://app.example.test');
		expect(location.searchParams.get('lang')).toBe('fr');
		expect(location.searchParams.has('request_id')).toBe(true);
	});

	it('redirects an error only after the redirect URI was checked, with iss and state', async () => {
		const env = wire();
		await env.ready;
		const response = await env.endpoints.authorize(
			get('/authorize', query({ code_challenge: undefined })),
		);
		expect(response.status).toBe(302);
		const location = new URL(response.headers.get('location') ?? '');
		expect(location.origin + location.pathname).toBe(redirectUri);
		expect(location.searchParams.get('error')).toBe('invalid_request');
		expect(location.searchParams.get('state')).toBe('xyz');
		expect(location.searchParams.get('iss')).toBe(issuer);
	});

	it('shows, never redirects, an error before the redirect URI is checked', async () => {
		const env = wire();
		await env.ready;
		for (const params of [
			query({ redirect_uri: 'https://evil.example.test/cb' }),
			query({ client_id: 'nobody' }),
			query({ client_id: undefined }),
		]) {
			const response = await env.endpoints.authorize(get('/authorize', params));
			expect(response.status).toBe(400);
			expect(response.headers.get('location')).toBeNull();
			expect(response.headers.get('cache-control')).toBe('no-store');
			expect(response.headers.get('content-type')).toBe('application/json');
			expect(await response.json()).toMatchObject({
				error: expect.stringMatching(/^invalid_(request|client)$/),
			});
		}
	});

	it('hands an unredirectable error to errorPage', async () => {
		const env = setup();
		await env.ready;
		const endpoints = createOAuthEndpoints(env.oauth, {
			consentUrl: '/c',
			errorPage: (error) =>
				new Response(`<h1>${error.code}</h1>`, { status: 400 }),
		});
		const response = await endpoints.authorize(
			get('/authorize', query({ client_id: 'nobody' })),
		);
		expect(await response.text()).toBe('<h1>invalid_client</h1>');
	});

	it('accepts a loopback redirect on a port the client picked', async () => {
		const env = wire();
		await env.ready;
		await env.store.upsertClient({
			id: 'native',
			name: 'Native',
			redirectUris: ['http://127.0.0.1/callback'],
			source: 'registered',
			createdAt: env.clock.now(),
			expiresAt: null,
		});
		const response = await env.endpoints.authorize(
			get(
				'/authorize',
				query({
					client_id: 'native',
					redirect_uri: 'http://127.0.0.1:53211/callback',
				}),
			),
		);
		expect(response.headers.get('location')).toStartWith('/consent?');
	});

	it('refuses POST with 405 and Allow: GET', async () => {
		const { endpoints } = wire();
		const response = await endpoints.authorize(
			new Request(`${issuer}/authorize`, { method: 'POST' }),
		);
		expect(response.status).toBe(405);
		expect(response.headers.get('allow')).toBe('GET');
	});

	it('rethrows what is not an OAuthError', async () => {
		const env = wire();
		await env.ready;
		env.store.findClient = async () => {
			throw new Error('database down');
		};
		await expect(
			env.endpoints.authorize(get('/authorize', query())),
		).rejects.toThrow('database down');
	});
});

describe('token', () => {
	it('answers the tokens as JSON, no-store, from a form body', async () => {
		const env = wire();
		const code = await approved(env);
		const response = await env.endpoints.token(form(codeBody(code)));
		expect(response.status).toBe(200);
		expect(response.headers.get('cache-control')).toBe('no-store');
		expect(response.headers.get('pragma')).toBe('no-cache');
		expect(response.headers.get('content-type')).toBe('application/json');
		expect(await response.json()).toMatchObject({
			token_type: 'Bearer',
			scope: 'read write',
			expires_in: 3600,
		});
	});

	it('rotates a refresh token', async () => {
		const env = wire();
		const code = await approved(env);
		const first = (await (
			await env.endpoints.token(form(codeBody(code)))
		).json()) as { refresh_token: string };
		const response = await env.endpoints.token(
			form({
				grant_type: 'refresh_token',
				refresh_token: first.refresh_token,
				client_id: clientId,
			}),
		);
		expect(response.status).toBe(200);
		expect(await response.json()).toHaveProperty('refresh_token');
	});

	it('refuses JSON and other media types: a token request is a form', async () => {
		const env = wire();
		const code = await approved(env);
		for (const type of ['application/json', 'text/plain', '']) {
			const response = await env.endpoints.token(
				new Request(`${issuer}/token`, {
					method: 'POST',
					headers: type === '' ? {} : { 'content-type': type },
					body: JSON.stringify(codeBody(code)),
				}),
			);
			expect(response.status).toBe(400);
			expect(await response.json()).toMatchObject({ error: 'invalid_request' });
		}
	});

	it('ignores the query string: parameters travel in the body only', async () => {
		const env = wire();
		const code = await approved(env);
		const response = await env.endpoints.token(
			new Request(`${issuer}/token?${new URLSearchParams(codeBody(code))}`, {
				method: 'POST',
				headers: { 'content-type': 'application/x-www-form-urlencoded' },
				body: '',
			}),
		);
		expect(response.status).toBe(400);
		expect(await response.json()).toMatchObject({ error: 'invalid_request' });
	});

	it('refuses a body that is too large or repeats a parameter', async () => {
		const { endpoints } = wire();
		const large = await endpoints.token(
			new Request(`${issuer}/token`, {
				method: 'POST',
				headers: { 'content-type': 'application/x-www-form-urlencoded' },
				body: `grant_type=authorization_code&junk=${'a'.repeat(20_000)}`,
			}),
		);
		expect(large.status).toBe(400);
		const twice = await endpoints.token(
			new Request(`${issuer}/token`, {
				method: 'POST',
				headers: { 'content-type': 'application/x-www-form-urlencoded' },
				body: 'grant_type=refresh_token&grant_type=authorization_code',
			}),
		);
		expect(twice.status).toBe(400);
		expect(await twice.json()).toMatchObject({ error: 'invalid_request' });
	});

	it('answers an unsupported or missing grant_type as RFC 6749 §5.2 says', async () => {
		const { endpoints } = wire();
		const unsupported = await endpoints.token(
			form({ grant_type: 'password', client_id: clientId }),
		);
		expect(unsupported.status).toBe(400);
		expect(await unsupported.json()).toMatchObject({
			error: 'unsupported_grant_type',
		});
		const missing = await endpoints.token(form({ client_id: clientId }));
		expect(await missing.json()).toMatchObject({ error: 'invalid_request' });
	});

	it('answers a spent code as a uniform invalid_grant, 400, no-store', async () => {
		const env = wire();
		const code = await approved(env);
		await env.endpoints.token(form(codeBody(code)));
		const response = await env.endpoints.token(form(codeBody(code)));
		expect(response.status).toBe(400);
		expect(response.headers.get('cache-control')).toBe('no-store');
		expect(await response.json()).toEqual({
			error: 'invalid_grant',
			error_description:
				'the authorization grant is invalid, expired or revoked',
		});
	});

	it('does not leak why a refresh token failed: every cause has the same body, and onError has the detail', async () => {
		const env = wire();
		const code = await approved(env);
		const issued = (await (
			await env.endpoints.token(form(codeBody(code)))
		).json()) as { refresh_token: string };
		const refresh = (token: string, client = clientId) =>
			env.endpoints.token(
				form({
					grant_type: 'refresh_token',
					refresh_token: token,
					client_id: client,
				}),
			);
		const bodies = [
			await (await refresh('never-issued')).json(), // unknown
			await (await refresh(issued.refresh_token, 'client-2')).json(), // other client
		];
		await refresh(issued.refresh_token); // rotates it
		bodies.push(await (await refresh(issued.refresh_token)).json()); // reused: revokes the grant
		bodies.push(await (await refresh(issued.refresh_token)).json()); // grant revoked
		for (const body of bodies) {
			expect(body).toEqual(bodies[0]);
		}
		expect(env.errors.filter((e) => e.startsWith('invalid_grant')).length).toBe(
			4,
		);
		expect(new Set(env.errors).size).toBeGreaterThan(2);
	});

	it('refuses client authentication in the Authorization header: 401 with WWW-Authenticate', async () => {
		const env = wire();
		const code = await approved(env);
		const response = await env.endpoints.token(
			form(codeBody(code), { authorization: `Basic ${btoa('client:secret')}` }),
		);
		expect(response.status).toBe(401);
		expect(response.headers.get('www-authenticate')).toStartWith('Basic');
		expect(await response.json()).toMatchObject({ error: 'invalid_client' });
	});

	it('answers an unknown client in the body as 400, since no header authentication was tried', async () => {
		const env = wire();
		const code = await approved(env);
		const response = await env.endpoints.token(
			form({ ...codeBody(code), client_id: 'nobody' }),
		);
		expect(response.status).toBe(400);
		expect(response.headers.get('www-authenticate')).toBeNull();
	});

	it('refuses GET with 405 and Allow: POST', async () => {
		const { endpoints } = wire();
		const response = await endpoints.token(get('/token'));
		expect(response.status).toBe(405);
		expect(response.headers.get('allow')).toBe('POST');
	});
});

describe('revoke (RFC 7009)', () => {
	async function issued() {
		const env = wire();
		const code = await approved(env);
		const tokens = (await (
			await env.endpoints.token(form(codeBody(code)))
		).json()) as { access_token: string; refresh_token: string };
		return { env, tokens };
	}
	const revoking = (body: Record<string, string>) =>
		new Request(`${issuer}/revoke`, {
			method: 'POST',
			headers: { 'content-type': 'application/x-www-form-urlencoded' },
			body: new URLSearchParams(body),
		});

	it('answers 200 with an empty body, and the token no longer works', async () => {
		const { env, tokens } = await issued();
		const response = await env.endpoints.revoke(
			revoking({ token: tokens.refresh_token, client_id: clientId }),
		);
		expect(response.status).toBe(200);
		expect(response.headers.get('cache-control')).toBe('no-store');
		expect(await response.text()).toBe('');
		const again = await env.endpoints.token(
			form({
				grant_type: 'refresh_token',
				refresh_token: tokens.refresh_token,
				client_id: clientId,
			}),
		);
		expect(again.status).toBe(400);
	});

	it('answers 200 for an unknown token, and for another client, without revoking', async () => {
		const { env, tokens } = await issued();
		expect(
			(
				await env.endpoints.revoke(
					revoking({ token: 'never-issued', client_id: clientId }),
				)
			).status,
		).toBe(200);
		expect(
			(
				await env.endpoints.revoke(
					revoking({ token: tokens.refresh_token, client_id: 'client-2' }),
				)
			).status,
		).toBe(200);
		const still = await env.endpoints.token(
			form({
				grant_type: 'refresh_token',
				refresh_token: tokens.refresh_token,
				client_id: clientId,
			}),
		);
		expect(still.status).toBe(200);
	});

	it('requires client_id', async () => {
		const { env, tokens } = await issued();
		const response = await env.endpoints.revoke(
			revoking({ token: tokens.refresh_token }),
		);
		expect(response.status).toBe(400);
		expect(await response.json()).toMatchObject({ error: 'invalid_request' });
	});

	it('requires a token, a form body and POST', async () => {
		const { env } = await issued();
		expect(
			(await env.endpoints.revoke(revoking({ client_id: clientId }))).status,
		).toBe(400);
		const json = await env.endpoints.revoke(
			new Request(`${issuer}/revoke`, {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: '{"token":"x","client_id":"client-1"}',
			}),
		);
		expect(json.status).toBe(400);
		const wrong = await env.endpoints.revoke(get('/revoke'));
		expect(wrong.status).toBe(405);
		expect(wrong.headers.get('allow')).toBe('POST');
	});
});

describe('register (RFC 7591)', () => {
	const registering = (body: string, type = 'application/json') =>
		new Request(`${issuer}/register`, {
			method: 'POST',
			headers: { 'content-type': type },
			body,
		});

	it('answers 201 with the client, no-store', async () => {
		const { endpoints } = wire();
		const response = await endpoints.register?.(
			registering(
				JSON.stringify({
					client_name: 'Chat',
					redirect_uris: ['https://chat.example.test/cb'],
				}),
			),
		);
		expect(response?.status).toBe(201);
		expect(response?.headers.get('cache-control')).toBe('no-store');
		expect(await response?.json()).toMatchObject({
			client_name: 'Chat',
			redirect_uris: ['https://chat.example.test/cb'],
			token_endpoint_auth_method: 'none',
		});
	});

	it('registers a client that can then authorize', async () => {
		const env = wire();
		const registered = (await (
			await env.endpoints.register?.(
				registering(
					JSON.stringify({ redirect_uris: ['http://127.0.0.1/callback'] }),
				),
			)
		)?.json()) as { client_id: string };
		const response = await env.endpoints.authorize(
			get(
				'/authorize',
				query({
					client_id: registered.client_id,
					redirect_uri: 'http://127.0.0.1:40000/callback',
					code_challenge: challenge,
				}),
			),
		);
		expect(response.headers.get('location')).toStartWith('/consent?');
	});

	it('names invalid_redirect_uri and invalid_client_metadata with 400', async () => {
		const { endpoints } = wire();
		const bad = await endpoints.register?.(
			registering(
				JSON.stringify({ redirect_uris: ['http://evil.example.test/cb'] }),
			),
		);
		expect(bad?.status).toBe(400);
		expect(await bad?.json()).toMatchObject({ error: 'invalid_redirect_uri' });
		const none = await endpoints.register?.(
			registering(
				JSON.stringify({
					redirect_uris: ['https://chat.example.test/cb'],
					token_endpoint_auth_method: 'client_secret_basic',
				}),
			),
		);
		expect(await none?.json()).toMatchObject({
			error: 'invalid_client_metadata',
		});
	});

	it('refuses a body that is not JSON, not an object, too large or not application/json', async () => {
		const { endpoints } = wire();
		for (const request of [
			registering('{nope'),
			registering('[1]'),
			registering(`{"client_name":"${'a'.repeat(20_000)}"}`),
			registering('{}', 'application/x-www-form-urlencoded'),
		]) {
			const response = await endpoints.register?.(request);
			expect(response?.status).toBe(400);
			expect(await response?.json()).toMatchObject({
				error: 'invalid_client_metadata',
			});
		}
	});

	it('refuses GET with 405 and Allow: POST', async () => {
		const { endpoints } = wire();
		const response = await endpoints.register?.(get('/register'));
		expect(response?.status).toBe(405);
		expect(response?.headers.get('allow')).toBe('POST');
	});
});
