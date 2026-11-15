import { describe, expect, it } from 'bun:test';
import { deviceParams, deviceSetup, pollParams } from '../../../test/device';
import { refused } from '../../../test/flow';
import type { OAuthError } from '../errors';

describe('device approval: scopes and freshness', () => {
	it('narrows to a subset of what was asked', async () => {
		const { oauth, user, clock } = await deviceSetup();
		const asked = await oauth.authorizeDevice(deviceParams());
		await oauth.approveDevice(user, asked.user_code, { scopes: ['read'] });
		clock.advance(6_000);
		const tokens = await oauth.exchangeDeviceCode(
			pollParams(asked.device_code),
		);
		expect(tokens.scope).toBe('read');
	});

	it('refuses scopes wider than requested, and leaves the request pending', async () => {
		const { oauth, user } = await deviceSetup();
		const asked = await oauth.authorizeDevice(deviceParams({ scope: 'read' }));
		const error = (await refused(
			oauth.approveDevice(user, asked.user_code, { scopes: ['read', 'write'] }),
		)) as OAuthError;
		expect(error.code).toBe('invalid_scope');
		expect(await oauth.deviceRequest(asked.user_code)).not.toBeNull();
	});

	it('with freshWithin set, wants the Authenticated of a recent sign-in', async () => {
		const { oauth, user, clock } = await deviceSetup({ freshWithin: '5m' });
		const asked = await oauth.authorizeDevice(deviceParams());
		expect(
			await refused(oauth.approveDevice(user, asked.user_code)),
		).toBeInstanceOf(TypeError);
		const who = {
			via: 'session' as const,
			user: { id: user.id },
			session: {
				authenticatedAt: new Date(clock.now().getTime() - 3_600_000),
				userId: user.id,
			},
		};
		await expect(
			oauth.approveDevice(who, asked.user_code),
		).rejects.toBeDefined();
		const fresh = {
			...who,
			session: { ...who.session, authenticatedAt: clock.now() },
		};
		await oauth.approveDevice(fresh, asked.user_code);
	});

	it('refuses a bad bound before deciding', async () => {
		const { oauth, user } = await deviceSetup();
		const asked = await oauth.authorizeDevice(deviceParams());
		expect(
			await refused(
				oauth.approveDevice(user, asked.user_code, {
					bound: { type: '', id: 'x' },
				}),
			),
		).toBeInstanceOf(TypeError);
		expect(await oauth.deviceRequest(asked.user_code)).not.toBeNull();
	});
});
