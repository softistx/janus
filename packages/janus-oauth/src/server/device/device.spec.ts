import { describe, expect, it } from 'bun:test';
import {
	deviceParams,
	deviceSetup,
	deviceUri,
	pollParams,
} from '../../../test/device';
import { refused, resource } from '../../../test/flow';
import { DEVICE_GRANT } from '../../store/types';
import type { OAuthError } from '../errors';

const code = (error: unknown) => (error as OAuthError).code;

describe('device authorization grant', () => {
	it('runs the round trip: codes, approval, tokens once', async () => {
		const { oauth, user, store, clock } = await deviceSetup();
		const asked = await oauth.authorizeDevice(deviceParams());
		expect(asked.user_code).toMatch(
			/^[BCDFGHJKLMNPQRSTVWXZ]{4}-[BCDFGHJKLMNPQRSTVWXZ]{4}$/,
		);
		expect(asked.verification_uri).toBe(deviceUri);
		expect(
			new URL(asked.verification_uri_complete).searchParams.get('user_code'),
		).toBe(asked.user_code);
		expect(asked.expires_in).toBe(600);
		expect(asked.interval).toBe(5);

		const seen = await oauth.deviceRequest(
			asked.user_code.toLowerCase().replace('-', ' '),
		);
		expect(seen).toMatchObject({
			client: { id: 'device-1', name: 'Device client' },
			resource,
			scopes: ['read', 'write'],
		});
		expect(
			await refused(oauth.exchangeDeviceCode(pollParams(asked.device_code))),
		).toMatchObject({
			code: 'authorization_pending',
		});

		const { grantId } = await oauth.approveDevice(user, asked.user_code);
		expect(await store.findGrant(grantId)).toMatchObject({
			userId: user.id,
			revokedAt: null,
		});
		clock.advance(6_000);
		const tokens = await oauth.exchange(
			pollParams(asked.device_code, { resource }),
		);
		expect(tokens).toMatchObject({ token_type: 'Bearer', scope: 'read write' });
		expect(await oauth.deviceRequest(asked.user_code)).toBeNull();
	});

	it('stores neither code', async () => {
		const { oauth, store } = await deviceSetup();
		const asked = await oauth.authorizeDevice(deviceParams());
		const json = JSON.stringify(
			await store.findDeviceAuthorization?.(
				(await import('./user-code')).hashUserCode(asked.user_code),
			),
		);
		expect(json).not.toContain(asked.device_code);
		expect(json).not.toContain(asked.user_code.replace('-', ''));
	});

	it('refuses a client that did not opt in with unauthorized_client', async () => {
		const { oauth } = await deviceSetup({}, ['authorization_code']);
		expect(code(await refused(oauth.authorizeDevice(deviceParams())))).toBe(
			'unauthorized_client',
		);
		expect(code(await refused(oauth.exchangeDeviceCode(pollParams('x'))))).toBe(
			'unauthorized_client',
		);
	});

	it('refuses an unknown client with invalid_client', async () => {
		const { oauth } = await deviceSetup();
		expect(
			code(
				await refused(
					oauth.authorizeDevice(deviceParams({ client_id: 'nobody' })),
				),
			),
		).toBe('invalid_client');
	});

	it('answers unsupported_grant_type when deviceAuthorization is unset', async () => {
		const { setup } = await import('../../../test/flow');
		const env = setup();
		await env.ready;
		expect(code(await refused(env.oauth.authorizeDevice(deviceParams())))).toBe(
			'unsupported_grant_type',
		);
		expect(code(await refused(env.oauth.exchange(pollParams('x'))))).toBe(
			'unsupported_grant_type',
		);
	});

	it('validates scopes and resource like authorize', async () => {
		const { oauth } = await deviceSetup();
		expect(
			code(
				await refused(oauth.authorizeDevice(deviceParams({ scope: 'admin' }))),
			),
		).toBe('invalid_scope');
		expect(
			code(
				await refused(
					oauth.authorizeDevice(deviceParams({ resource: 'https://x.test/' })),
				),
			),
		).toBe('invalid_target');
	});

	it('refuses a request with no scope', async () => {
		const { oauth } = await deviceSetup();
		for (const scope of [undefined, '', '  ']) {
			expect(
				code(await refused(oauth.authorizeDevice(deviceParams({ scope })))),
			).toBe('invalid_scope');
		}
	});

	it('refuses a verificationUri that is not absolute, and a store without the capability', async () => {
		const { setup } = await import('../../../test/flow');
		expect(() =>
			setup({ deviceAuthorization: { verificationUri: '/device' } }),
		).toThrow(TypeError);
		const { createMemoryOAuthStore } = await import('../../store/memory');
		const store = createMemoryOAuthStore();
		for (const method of [
			'insertDeviceAuthorization',
			'findDeviceAuthorization',
			'decideDeviceAuthorization',
			'pollDeviceAuthorization',
		] as const) {
			delete (store as unknown as Record<string, unknown>)[method];
		}
		expect(() =>
			setup({ store, deviceAuthorization: { verificationUri: deviceUri } }),
		).toThrow(/OAuthDeviceAuthorizations/);
		expect(() => setup({ store })).not.toThrow();
	});

	it('redraws the user code when the insert collides, and gives up after a bound', async () => {
		const { oauth, store } = await deviceSetup();
		const real = store.insertDeviceAuthorization?.bind(store);
		let calls = 0;
		store.insertDeviceAuthorization = async (record) => {
			calls += 1;
			return calls < 3 ? false : (real?.(record) ?? false);
		};
		await oauth.authorizeDevice(deviceParams());
		expect(calls).toBe(3);
		store.insertDeviceAuthorization = async () => false;
		expect(code(await refused(oauth.authorizeDevice(deviceParams())))).toBe(
			'temporarily_unavailable',
		);
	});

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
