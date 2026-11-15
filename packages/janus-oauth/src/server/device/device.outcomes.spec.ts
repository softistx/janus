import { describe, expect, it } from 'bun:test';
import { deviceParams, deviceSetup, pollParams } from '../../../test/device';
import {
	clientId,
	codeOf,
	otherResource,
	query,
	refused,
	resource,
	tokenRequest,
} from '../../../test/flow';
import { DEVICE_GRANT } from '../../store/types';
import type { OAuthError } from '../errors';

const code = (error: unknown) => (error as OAuthError).code;

describe('device grant: outcomes that must not spend the approval', () => {
	it('a resource mismatch leaves the approval collectable', async () => {
		const { oauth, user, clock } = await deviceSetup();
		const asked = await oauth.authorizeDevice(deviceParams());
		await oauth.approveDevice(user, asked.user_code);
		clock.advance(6_000);
		const wrong = await refused(
			oauth.exchangeDeviceCode(
				pollParams(asked.device_code, { resource: otherResource }),
			),
		);
		expect(code(wrong)).toBe('invalid_grant');
		const tokens = await oauth.exchangeDeviceCode(
			pollParams(asked.device_code, { resource }),
		);
		expect(tokens.access_token).toBeString();
	});

	it('another client leaves the approval collectable', async () => {
		const { oauth, user, clock, store } = await deviceSetup();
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
		const stranger = await refused(
			oauth.exchangeDeviceCode(
				pollParams(asked.device_code, { client_id: 'device-2' }),
			),
		);
		expect(code(stranger)).toBe('invalid_grant');
		expect(
			(await oauth.exchangeDeviceCode(pollParams(asked.device_code)))
				.access_token,
		).toBeString();
	});
});

describe('device grant: deciding and revoking', () => {
	it('approveDevice on an approved, denied or lapsed code is invalid_request', async () => {
		const { oauth, user, clock } = await deviceSetup();
		const approved = await oauth.authorizeDevice(deviceParams());
		await oauth.approveDevice(user, approved.user_code);
		const denied = await oauth.authorizeDevice(deviceParams());
		await oauth.denyDevice(denied.user_code);
		const lapsed = await oauth.authorizeDevice(deviceParams());
		clock.advance(601_000);
		for (const one of [approved, denied, lapsed]) {
			expect(
				code(await refused(oauth.approveDevice(user, one.user_code))),
			).toBe('invalid_request');
		}
	});

	it('denyDevice on an unknown code is invalid_request', async () => {
		const { oauth } = await deviceSetup();
		expect(code(await refused(oauth.denyDevice('BCDF-GHJK')))).toBe(
			'invalid_request',
		);
	});

	it('a grant revoked between approval and poll is access_denied: the revoke spent the approval', async () => {
		const { oauth, user, clock, store } = await deviceSetup();
		const asked = await oauth.authorizeDevice(deviceParams());
		const { grantId } = await oauth.approveDevice(user, asked.user_code);
		await store.revokeGrant(grantId, clock.now());
		clock.advance(6_000);
		expect(
			code(
				await refused(oauth.exchangeDeviceCode(pollParams(asked.device_code))),
			),
		).toBe('access_denied');
	});

	it('a client without the URN still runs the code flow and refresh unchanged', async () => {
		const { oauth, user } = await deviceSetup();
		const { requestId } = await oauth.authorize(query());
		const { redirectTo } = await oauth.approve(user, requestId);
		const tokens = await oauth.exchange(tokenRequest(codeOf(redirectTo)));
		const refreshed = await oauth.exchange({
			grant_type: 'refresh_token',
			refresh_token: tokens.refresh_token,
			client_id: clientId,
		});
		expect(refreshed.access_token).toBeString();
	});
});
