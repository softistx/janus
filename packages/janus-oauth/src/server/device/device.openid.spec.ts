import { describe, expect, it } from 'bun:test';
import { deviceParams, deviceSetup, pollParams } from '../../../test/device';
import { bearer, refused } from '../../../test/flow';
import { hashOAuthSecret } from '../../secrets';
import { hashUserCode } from './user-code';

describe('device grant: the janus session id becomes the sid', () => {
	it('approveDevice with an Authenticated stores the session id on the device record and the tokens', async () => {
		const { oauth, auth, user, store, clock } = await deviceSetup();
		const { token } = await auth.signInProven(user.id);
		const current = await auth.authenticate(bearer(token));
		if (current === null) throw new Error('no session');
		const asked = await oauth.authorizeDevice(deviceParams());
		await oauth.approveDevice(current, asked.user_code);
		expect(
			await store.findDeviceAuthorization?.(hashUserCode(asked.user_code)),
		).toMatchObject({ status: 'approved', sid: current.session.id });
		clock.advance(6_000);
		const tokens = await oauth.exchangeDeviceCode(
			pollParams(asked.device_code),
		);
		expect(
			await store.findAccessToken(hashOAuthSecret(tokens.access_token)),
		).toMatchObject({ sid: current.session.id });
	});

	it('a bare user carries no sid, an explicit sid wins', async () => {
		const { oauth, auth, user, store } = await deviceSetup();
		const { token } = await auth.signInProven(user.id);
		const current = await auth.authenticate(bearer(token));
		if (current === null) throw new Error('no session');
		const bare = await oauth.authorizeDevice(deviceParams());
		await oauth.approveDevice(user, bare.user_code);
		expect(
			await store.findDeviceAuthorization?.(hashUserCode(bare.user_code)),
		).not.toHaveProperty('sid');
		const named = await oauth.authorizeDevice(deviceParams());
		await oauth.approveDevice(current, named.user_code, { sid: 'ses_given' });
		expect(
			await store.findDeviceAuthorization?.(hashUserCode(named.user_code)),
		).toMatchObject({ sid: 'ses_given' });
	});

	it('refuses an empty or non-string sid before the code is spent', async () => {
		const { oauth, user, store } = await deviceSetup();
		const asked = await oauth.authorizeDevice(deviceParams());
		for (const sid of ['', 7]) {
			const error = await refused(
				oauth.approveDevice(user, asked.user_code, { sid: sid as never }),
			);
			expect(error).toBeInstanceOf(TypeError);
			expect((error as Error).message).toBe(
				'approveDevice: sid must be a non-empty string',
			);
		}
		expect(
			await store.findDeviceAuthorization?.(hashUserCode(asked.user_code)),
		).toMatchObject({ status: 'pending' });
	});
});
