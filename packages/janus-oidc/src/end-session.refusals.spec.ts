import { describe, expect, test } from 'bun:test';
import { back, ready } from './end-session.fixtures';
import { END_SESSION_REFUSAL_REASONS } from './end-session-refusal';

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
			error_reason: 'redirect_not_registered',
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
		expect((await res.json()).error_reason).toBe('unknown_client');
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
		expect((await res.json()).error_reason).toBe('repeated_parameter');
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
		expect((await res.json()).error_reason).toBe('unknown_client');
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
		expect((await res.json()).error_reason).toBe('body_too_large');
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

	test('a POST of another content type: 400 unsupported_content_type', async () => {
		const env = await ready();
		const res = await env.end(
			new Request(env.provider.urls.endSession ?? '', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: '{}',
			}),
		);
		expect(res.status).toBe(400);
		expect(await res.json()).toEqual({
			error: 'invalid_request',
			error_description:
				'send the parameters as application/x-www-form-urlencoded',
			error_reason: 'unsupported_content_type',
		});
		expect(env.ended).toHaveLength(0);
	});

	test('a method other than GET or POST: 405 method_not_allowed', async () => {
		const env = await ready();
		const res = await env.end(
			new Request(env.provider.urls.endSession ?? '', { method: 'PUT' }),
		);
		expect(res.status).toBe(405);
		expect(res.headers.get('allow')).toBe('GET, POST');
		expect(await res.json()).toEqual({
			error: 'invalid_request',
			error_description: 'use GET, POST on this endpoint',
			error_reason: 'method_not_allowed',
		});
		expect(env.ended).toHaveLength(0);
	});

	test('every refusal reason is exported and distinct', () => {
		expect(Object.values(END_SESSION_REFUSAL_REASONS).sort()).toEqual([
			'body_too_large',
			'method_not_allowed',
			'redirect_not_registered',
			'repeated_parameter',
			'unknown_client',
			'unsupported_content_type',
		]);
	});
});
