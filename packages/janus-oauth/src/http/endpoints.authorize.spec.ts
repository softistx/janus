import { describe, expect, it } from 'bun:test';
import { issuer, query, redirectUri, setup } from '../../test/flow';
import { createOAuthEndpoints } from './endpoints';
import { get, wire } from './endpoints.fixtures';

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

	it('redirects invalid_scope with state and iss for a request without scope', async () => {
		const env = wire();
		await env.ready;
		const response = await env.endpoints.authorize(
			get('/authorize', query({ scope: undefined })),
		);
		expect(response.status).toBe(302);
		const location = new URL(response.headers.get('location') ?? '');
		expect(location.searchParams.get('error')).toBe('invalid_scope');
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
