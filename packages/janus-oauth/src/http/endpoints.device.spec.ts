import { describe, expect, it } from 'bun:test';
import {
	basic,
	clientId,
	confidentialId,
	confidentialSecret,
	issuer,
	resource,
	setup,
} from '../../test/flow';
import { hashOAuthSecret } from '../secrets';
import {
	deviceParams,
	deviceSetup,
	deviceUri,
	pollParams,
} from '../server/device/device.fixtures';
import { DEVICE_GRANT } from '../server/device/grant';
import { createOAuthEndpoints } from './endpoints';
import { get } from './endpoints.fixtures';

async function deviceWire() {
	const env = await deviceSetup();
	const errors: string[] = [];
	const endpoints = createOAuthEndpoints(env.oauth, {
		consentUrl: '/consent',
		onError: (error) => errors.push(`${error.code}: ${error.message}`),
	});
	await env.store.upsertClient({
		id: confidentialId,
		name: 'Confidential device client',
		redirectUris: [],
		source: 'registered',
		createdAt: env.clock.now(),
		expiresAt: null,
		tokenEndpointAuthMethod: 'client_secret_basic',
		secretHash: hashOAuthSecret(confidentialSecret),
		grantTypes: [DEVICE_GRANT],
	});
	const post = (
		path: string,
		body: Record<string, string | undefined>,
		headers: Record<string, string> = {},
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
	return { ...env, endpoints, post, errors };
}

describe('device authorization endpoint (RFC 8628)', () => {
	it('answers the codes as JSON, no-store', async () => {
		const { endpoints, post } = await deviceWire();
		const response = await endpoints.deviceAuthorization?.(
			post('/device_authorization', deviceParams()),
		);
		expect(response?.status).toBe(200);
		expect(response?.headers.get('cache-control')).toBe('no-store');
		expect(response?.headers.get('content-type')).toBe('application/json');
		const body = (await response?.json()) as Record<string, unknown>;
		expect(body).toMatchObject({
			verification_uri: deviceUri,
			expires_in: 600,
			interval: 5,
		});
		for (const key of [
			'device_code',
			'user_code',
			'verification_uri_complete',
		]) {
			expect(body[key]).toBeString();
		}
	});

	it('is mounted as a POST route, announced in the urls', async () => {
		const { endpoints } = await deviceWire();
		expect(endpoints.urls.deviceAuthorization).toBe(
			`${issuer}/device_authorization`,
		);
		expect(endpoints.routes).toContainEqual({
			method: 'POST',
			path: '/device_authorization',
			handler: endpoints.deviceAuthorization as never,
		});
		const response = await endpoints.deviceAuthorization?.(
			get('/device_authorization'),
		);
		expect(response?.status).toBe(405);
	});

	it('has no route without the deviceAuthorization option', async () => {
		const env = setup();
		const endpoints = createOAuthEndpoints(env.oauth, {
			consentUrl: '/consent',
		});
		expect(endpoints.deviceAuthorization).toBeUndefined();
		expect(endpoints.urls.deviceAuthorization).toBeUndefined();
		expect(endpoints.routes.map((r) => r.path)).not.toContain(
			'/device_authorization',
		);
	});

	it('takes a custom path', async () => {
		const env = await deviceSetup();
		const endpoints = createOAuthEndpoints(env.oauth, {
			consentUrl: '/consent',
			endpoints: { deviceAuthorization: '/oauth/device' },
		});
		expect(endpoints.urls.deviceAuthorization).toBe(`${issuer}/oauth/device`);
	});

	it('refuses an unknown client with 401 invalid_client', async () => {
		const { endpoints, post } = await deviceWire();
		const response = await endpoints.deviceAuthorization?.(
			post('/device_authorization', deviceParams({ client_id: 'nobody' })),
		);
		expect(response?.status).toBe(401);
		expect(await response?.json()).toMatchObject({ error: 'invalid_client' });
	});

	it('refuses a client that did not opt in with unauthorized_client', async () => {
		const { endpoints, post } = await deviceWire();
		const response = await endpoints.deviceAuthorization?.(
			post('/device_authorization', deviceParams({ client_id: clientId })),
		);
		expect(response?.status).toBe(400);
		expect(await response?.json()).toMatchObject({
			error: 'unauthorized_client',
		});
	});

	it('refuses JSON and other media types: a device request is a form', async () => {
		const { endpoints } = await deviceWire();
		for (const type of ['application/json', 'text/plain', '']) {
			const response = await endpoints.deviceAuthorization?.(
				new Request(`${issuer}/device_authorization`, {
					method: 'POST',
					headers: type === '' ? {} : { 'content-type': type },
					body: JSON.stringify(deviceParams()),
				}),
			);
			expect(response?.status).toBe(400);
			expect(await response?.json()).toMatchObject({
				error: 'invalid_request',
			});
		}
	});

	it('authenticates a confidential client from the Basic header', async () => {
		const { endpoints, post } = await deviceWire();
		const response = await endpoints.deviceAuthorization?.(
			post(
				'/device_authorization',
				{ scope: 'read', resource },
				{ authorization: basic() },
			),
		);
		expect(response?.status).toBe(200);
		expect(await response?.json()).toHaveProperty('device_code');
	});

	it('answers 401 with WWW-Authenticate for a wrong secret or an unreadable Basic header', async () => {
		const { endpoints, post } = await deviceWire();
		for (const authorization of [
			basic(confidentialId, 'wrong'),
			'Basic !!!',
			`Basic ${btoa('no-colon')}`,
			'Basic ',
		]) {
			const response = await endpoints.deviceAuthorization?.(
				post(
					'/device_authorization',
					{ scope: 'read', resource },
					{ authorization },
				),
			);
			expect(response?.status).toBe(401);
			expect(response?.headers.get('www-authenticate')).toStartWith('Basic');
			expect(await response?.json()).toMatchObject({ error: 'invalid_client' });
		}
	});

	it('never puts a device_code in an error body or in what onError receives', async () => {
		const { endpoints, post, errors } = await deviceWire();
		const asked = (await (
			await endpoints.deviceAuthorization?.(
				post('/device_authorization', deviceParams()),
			)
		)?.json()) as { device_code: string };
		const bodies = [
			await endpoints.token(
				post('/token', pollParams(asked.device_code, { resource })),
			),
			await endpoints.token(
				post('/token', pollParams(asked.device_code, { resource })),
			),
			await endpoints.token(
				post('/token', pollParams(asked.device_code, { client_id: 'nobody' })),
			),
		];
		const texts = await Promise.all(bodies.map((r) => r.text()));
		expect(errors.length).toBeGreaterThan(0);
		for (const text of [...texts, ...errors]) {
			expect(text).not.toContain(asked.device_code);
		}
	});

	it('refuses an unknown scope with invalid_scope', async () => {
		const { endpoints, post } = await deviceWire();
		const response = await endpoints.deviceAuthorization?.(
			post('/device_authorization', deviceParams({ scope: 'admin' })),
		);
		expect(response?.status).toBe(400);
		expect(await response?.json()).toMatchObject({ error: 'invalid_scope' });
	});

	it('polls until approved: authorization_pending, slow_down, then tokens', async () => {
		const { endpoints, post, oauth, user, clock } = await deviceWire();
		const asked = (await (
			await endpoints.deviceAuthorization?.(
				post('/device_authorization', deviceParams()),
			)
		)?.json()) as { device_code: string; user_code: string };
		const poll = async () => {
			const response = await endpoints.token(
				post('/token', pollParams(asked.device_code, { resource })),
			);
			return { response, body: (await response.json()) as unknown };
		};

		const pending = await poll();
		expect(pending.response.status).toBe(400);
		expect(pending.response.headers.get('cache-control')).toBe('no-store');
		expect(pending.body).toMatchObject({ error: 'authorization_pending' });

		const tooFast = await poll();
		expect(tooFast.response.status).toBe(400);
		expect(tooFast.body).toMatchObject({ error: 'slow_down' });

		await oauth.approveDevice(user, asked.user_code);
		clock.advance(11_000);
		const done = await poll();
		expect(done.response.status).toBe(200);
		expect(done.body).toMatchObject({
			token_type: 'Bearer',
			scope: 'read write',
		});
		expect(done.body).toHaveProperty('access_token');

		const again = await poll();
		expect(again.response.status).toBe(400);
		expect(again.body).toHaveProperty('error');
	});

	it('answers expired_token and access_denied as RFC 8628 §3.5 names them', async () => {
		const { endpoints, post, oauth, clock } = await deviceWire();
		const ask = async () =>
			(await (
				await endpoints.deviceAuthorization?.(
					post('/device_authorization', deviceParams()),
				)
			)?.json()) as { device_code: string; user_code: string };
		const poll = async (code: string) =>
			(await (
				await endpoints.token(post('/token', pollParams(code, { resource })))
			).json()) as { error: string };

		const denied = await ask();
		await oauth.denyDevice(denied.user_code);
		clock.advance(6_000);
		expect((await poll(denied.device_code)).error).toBe('access_denied');

		const lapsed = await ask();
		clock.advance(601_000);
		expect((await poll(lapsed.device_code)).error).toBe('expired_token');
	});
});

describe('device metadata', () => {
	it('announces the endpoint and the grant only when the option is set', async () => {
		const { endpoints } = await deviceWire();
		const body = (await (
			await endpoints.metadata(get('/.well-known/oauth-authorization-server'))
		).json()) as Record<string, unknown>;
		expect(body['device_authorization_endpoint']).toBe(
			`${issuer}/device_authorization`,
		);
		expect(body['grant_types_supported']).toEqual([
			'authorization_code',
			'refresh_token',
			DEVICE_GRANT,
		]);
	});
});
