import { describe, expect, it } from 'bun:test';
import { deviceParams, deviceSetup, pollParams } from '../../../test/device';
import { refused } from '../../../test/flow';
import { DEVICE_GRANT } from '../../store/types';
import type { OAuthError } from '../errors';

const code = (error: unknown) => (error as OAuthError).code;

describe('device authorization grant: polling and decisions', () => {
	it('answers slow_down, then pending after the raised interval', async () => {
		const { oauth, clock } = await deviceSetup();
		const asked = await oauth.authorizeDevice(deviceParams());
		const poll = () => oauth.exchangeDeviceCode(pollParams(asked.device_code));
		clock.advance(6_000);
		expect(code(await refused(poll()))).toBe('authorization_pending');
		clock.advance(1_000);
		expect(code(await refused(poll()))).toBe('slow_down');
		clock.advance(6_000);
		expect(code(await refused(poll()))).toBe('slow_down'); // 10 s, then 15 s
		clock.advance(16_000);
		expect(code(await refused(poll()))).toBe('authorization_pending');
	});

	it('answers expired_token once the codes lapsed', async () => {
		const { oauth, clock, user } = await deviceSetup();
		const asked = await oauth.authorizeDevice(deviceParams());
		clock.advance(601_000);
		expect(
			code(
				await refused(oauth.exchangeDeviceCode(pollParams(asked.device_code))),
			),
		).toBe('expired_token');
		expect(await oauth.deviceRequest(asked.user_code)).toBeNull();
		expect(
			code(await refused(oauth.approveDevice(user, asked.user_code))),
		).toBe('invalid_request');
	});

	it('denies: the poll is access_denied and the request is decided', async () => {
		const { oauth, clock, user } = await deviceSetup();
		const asked = await oauth.authorizeDevice(deviceParams());
		await oauth.denyDevice(asked.user_code);
		clock.advance(6_000);
		expect(
			code(
				await refused(oauth.exchangeDeviceCode(pollParams(asked.device_code))),
			),
		).toBe('access_denied');
		expect(
			code(await refused(oauth.approveDevice(user, asked.user_code))),
		).toBe('invalid_request');
		expect(code(await refused(oauth.denyDevice('BBBB-BBBB')))).toBe(
			'invalid_request',
		);
	});

	it('answers invalid_grant for an unknown device code', async () => {
		const { oauth } = await deviceSetup();
		expect(
			code(await refused(oauth.exchangeDeviceCode(pollParams('nope')))),
		).toBe('invalid_grant');
	});

	it('revokes the grant on a replay', async () => {
		const { oauth, clock, user, store } = await deviceSetup();
		const asked = await oauth.authorizeDevice(deviceParams());
		const { grantId } = await oauth.approveDevice(user, asked.user_code);
		clock.advance(6_000);
		await oauth.exchangeDeviceCode(pollParams(asked.device_code));
		clock.advance(6_000);
		expect(
			code(
				await refused(oauth.exchangeDeviceCode(pollParams(asked.device_code))),
			),
		).toBe('invalid_grant');
		expect((await store.findGrant(grantId))?.revokedAt).not.toBeNull();
	});

	it('refuses a device code presented by another client', async () => {
		const { oauth, user, store, clock } = await deviceSetup();
		await store.upsertClient({
			id: 'device-2',
			name: 'Other',
			redirectUris: [],
			source: 'registered',
			createdAt: clock.now(),
			expiresAt: null,
			grantTypes: [DEVICE_GRANT],
		});
		const asked = await oauth.authorizeDevice(deviceParams());
		await oauth.approveDevice(user, asked.user_code);
		clock.advance(6_000);
		expect(
			code(
				await refused(
					oauth.exchangeDeviceCode(
						pollParams(asked.device_code, { client_id: 'device-2' }),
					),
				),
			),
		).toBe('invalid_grant');
	});
});
