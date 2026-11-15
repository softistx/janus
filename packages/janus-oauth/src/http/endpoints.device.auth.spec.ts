import { describe, expect, it } from 'bun:test';
import { basic, clientId, confidentialId, resource } from '../../test/flow';
import { deviceParams } from '../server/device/device.fixtures';
import { deviceWire } from './endpoints.device.fixtures';

describe('device authorization endpoint: client authentication', () => {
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
});
