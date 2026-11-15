import { describe, expect, it } from 'bun:test';
import { deviceParams, deviceSetup, deviceUri } from '../../test/device';
import { issuer, setup } from '../../test/flow';
import { createOAuthEndpoints } from './endpoints';
import { deviceWire } from './endpoints.device.fixtures';
import { get } from './endpoints.fixtures';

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

	it('refuses a request without scope with invalid_scope', async () => {
		const { endpoints, post } = await deviceWire();
		const response = await endpoints.deviceAuthorization?.(
			post('/device_authorization', deviceParams({ scope: undefined })),
		);
		expect(response?.status).toBe(400);
		expect(await response?.json()).toMatchObject({ error: 'invalid_scope' });
	});

	it('refuses an unknown scope with invalid_scope', async () => {
		const { endpoints, post } = await deviceWire();
		const response = await endpoints.deviceAuthorization?.(
			post('/device_authorization', deviceParams({ scope: 'admin' })),
		);
		expect(response?.status).toBe(400);
		expect(await response?.json()).toMatchObject({ error: 'invalid_scope' });
	});
});
