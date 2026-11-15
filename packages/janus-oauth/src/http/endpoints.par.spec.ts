import { describe, expect, it } from 'bun:test';
import { basic, challenge, clientId, issuer, query } from '../../test/flow';
import { createOAuthEndpoints } from './endpoints';
import { wire } from './endpoints.fixtures';

const post = (
	body: Record<string, string | undefined>,
	headers: Record<string, string> = {},
	path = '/par',
) =>
	new Request(`${issuer}${path}`, {
		method: 'POST',
		headers: {
			'content-type': 'application/x-www-form-urlencoded',
			...headers,
		},
		body: new URLSearchParams(
			Object.entries(body).filter(
				(entry): entry is [string, string] => entry[1] !== undefined,
			),
		),
	});

const parWire = () => wire({ pushedAuthorizationRequests: {} });

describe('pushed authorization request endpoint (RFC 9126)', () => {
	it('answers 201 with the request_uri, no-store', async () => {
		const env = parWire();
		await env.ready;
		const response = await env.endpoints.pushedAuthorizationRequest?.(
			post(query()),
		);
		expect(response?.status).toBe(201);
		expect(response?.headers.get('cache-control')).toBe('no-store');
		expect(response?.headers.get('content-type')).toBe('application/json');
		const body = (await response?.json()) as Record<string, unknown>;
		expect(body['expires_in']).toBe(60);
		expect(body['request_uri']).toMatch(
			/^urn:ietf:params:oauth:request_uri:[\w-]{43}$/,
		);
	});

	it('feeds /authorize with the request_uri it answered', async () => {
		const env = parWire();
		await env.ready;
		const pushed = (await (
			await env.endpoints.pushedAuthorizationRequest?.(post(query()))
		)?.json()) as { request_uri: string };
		const response = await env.endpoints.authorize(
			new Request(
				`${issuer}/authorize?${new URLSearchParams({
					client_id: clientId,
					request_uri: pushed.request_uri,
				})}`,
			),
		);
		expect(response.status).toBe(302);
		expect(response.headers.get('location')).toContain('/consent');
	});

	it('authenticates a confidential client in the Basic header', async () => {
		const env = parWire();
		await env.ready;
		const response = await env.endpoints.pushedAuthorizationRequest?.(
			post(query({ client_id: undefined }), { authorization: basic() }),
		);
		expect(response?.status).toBe(201);
	});

	it('answers a bad secret 401 with WWW-Authenticate', async () => {
		const env = parWire();
		await env.ready;
		const response = await env.endpoints.pushedAuthorizationRequest?.(
			post(query({ client_id: undefined }), {
				authorization: basic('confidential-1', 'wrong'),
			}),
		);
		expect(response?.status).toBe(401);
		expect(response?.headers.get('www-authenticate')).toContain('Basic');
		expect(await response?.json()).toMatchObject({ error: 'invalid_client' });
	});

	it('answers a failed check as JSON 400, never a redirect', async () => {
		const env = parWire();
		await env.ready;
		const response = await env.endpoints.pushedAuthorizationRequest?.(
			post(query({ code_challenge: undefined })),
		);
		expect(response?.status).toBe(400);
		expect(response?.headers.get('location')).toBeNull();
		expect(await response?.json()).toMatchObject({ error: 'invalid_request' });
		expect(env.errors).toHaveLength(1);
		expect(challenge).toBeString();
	});

	it('is mounted as a POST route, announced in the urls', async () => {
		const { endpoints } = parWire();
		expect(endpoints.urls.pushedAuthorizationRequest).toBe(`${issuer}/par`);
		expect(endpoints.routes).toContainEqual({
			method: 'POST',
			path: '/par',
			handler: endpoints.pushedAuthorizationRequest as never,
		});
		const response = await endpoints.pushedAuthorizationRequest?.(
			new Request(`${issuer}/par`),
		);
		expect(response?.status).toBe(405);
		expect(response?.headers.get('allow')).toBe('POST');
	});

	it('has no route without the pushedAuthorizationRequests option', () => {
		const { endpoints } = wire();
		expect(endpoints.pushedAuthorizationRequest).toBeUndefined();
		expect(endpoints.urls.pushedAuthorizationRequest).toBeUndefined();
		expect(endpoints.routes.map((r) => r.path)).not.toContain('/par');
	});

	it('takes a custom path', () => {
		const env = parWire();
		const endpoints = createOAuthEndpoints(env.oauth, {
			consentUrl: '/consent',
			endpoints: { pushedAuthorizationRequest: '/oauth/par' },
		});
		expect(endpoints.urls.pushedAuthorizationRequest).toBe(
			`${issuer}/oauth/par`,
		);
	});
});
