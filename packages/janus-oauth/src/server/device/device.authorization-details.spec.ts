import { describe, expect, it } from 'bun:test';
import { deviceParams, deviceSetup, pollParams } from '../../../test/device';
import { resource } from '../../../test/flow';
import { payment } from '../authorization-details.fixtures';

describe('device approval and a standing grant that holds authorization details', () => {
	it('keeps the details and spares the tokens: until the device flow carries details, it is no narrowing', async () => {
		const { oauth, user, store, clock } = await deviceSetup();
		const now = clock.now();
		await store.upsertGrant({
			id: 'grant-with-details',
			userId: user.id,
			clientId: 'device-1',
			resource,
			scopes: ['read', 'write'],
			authorizationDetails: [payment],
			createdAt: now,
			updatedAt: now,
			revokedAt: null,
		});
		const first = await oauth.authorizeDevice(deviceParams());
		await oauth.approveDevice(user, first.user_code);
		clock.advance(6_000);
		const tokens = await oauth.exchangeDeviceCode(
			pollParams(first.device_code),
		);

		const again = await oauth.authorizeDevice(deviceParams());
		const { grantId } = await oauth.approveDevice(user, again.user_code);

		expect(grantId).toBe('grant-with-details');
		const grant = await store.findGrant(grantId);
		expect(grant?.authorizationDetails).toEqual([payment]);
		expect(grant?.revokedAt).toBeNull();
		expect(
			(await oauth.introspect({ token: tokens.access_token }))?.active,
		).toBe(true);
	});
});
