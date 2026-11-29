import { describe, expect, test } from 'bun:test';
import { back, ready } from './end-session.fixtures';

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

	test('refusals are not cacheable', async () => {
		const env = await ready();
		const res = await env.end(
			new Request(env.url({ post_logout_redirect_uri: back })),
		);
		expect(res.status).toBe(400);
		expect(res.headers.get('cache-control')).toBe('no-store');
		expect(res.headers.get('pragma')).toBe('no-cache');
	});

	test('a metadata client that cannot be fetched: 400, not a 500', async () => {
		const env = await ready(undefined, {
			registration: {
				metadataDocuments: {
					fetch: async () => {
						throw new Error('down');
					},
					resolve: async () => ['93.184.216.34'],
				},
			},
		});
		const res = await env.end(
			new Request(
				env.url({
					client_id: 'https://app.example/oauth/client.json',
					post_logout_redirect_uri: 'https://app.example/bye',
				}),
			),
		);
		expect(res.status).toBe(400);
		expect(res.headers.get('location')).toBeNull();
		expect(env.confirmed).toHaveLength(0);
	});

	test('a POST body past the cap: 400', async () => {
		const env = await ready();
		const res = await env.end(
			new Request(env.provider.urls.endSession ?? '', {
				method: 'POST',
				headers: { 'content-type': 'application/x-www-form-urlencoded' },
				body: `state=${'a'.repeat(20_000)}`,
			}),
		);
		expect(res.status).toBe(400);
		expect(env.ended).toHaveLength(0);
	});

	test('a multibyte POST body past the cap in bytes: 400', async () => {
		const env = await ready();
		const res = await env.end(
			new Request(env.provider.urls.endSession ?? '', {
				method: 'POST',
				headers: { 'content-type': 'application/x-www-form-urlencoded' },
				body: `state=${'é'.repeat(9_000)}`,
			}),
		);
		expect(res.status).toBe(400);
		expect(env.ended).toHaveLength(0);
	});
});
