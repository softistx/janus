import { describe, expect, it } from 'bun:test';
import { challenge, issuer, query } from '../server/flow.fixtures';
import { get, wire } from './endpoints.fixtures';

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
