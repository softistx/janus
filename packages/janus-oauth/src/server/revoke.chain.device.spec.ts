import { describe, expect, it } from 'bun:test';
import { deviceParams, deviceSetup, pollParams } from '../../test/device';
import { bearer, resource } from '../../test/flow';
import { DEVICE_GRANT } from '../store/types';

/** Two devices of one user signed in to the same client and resource. */
async function twoDevices() {
	const env = await deviceSetup({}, [DEVICE_GRANT, 'refresh_token']);
	const signIn = async () => {
		const asked = await env.oauth.authorizeDevice(deviceParams());
		await env.oauth.approveDevice(env.user, asked.user_code);
		env.clock.advance(6_000);
		const tokens = await env.oauth.exchange(
			pollParams(asked.device_code, { resource }),
		);
		return { ...tokens, refresh_token: tokens.refresh_token as string };
	};
	return { ...env, first: await signIn(), second: await signIn() };
}

describe('revoke a refresh token of a device sign-in', () => {
	it('ends that device only', async () => {
		const env = await twoDevices();
		await env.oauth.revoke({
			token: env.first.refresh_token,
			client_id: 'device-1',
		});
		expect(
			await env.oauth.authenticate(bearer(env.first.access_token), {
				resource,
			}),
		).toBeNull();
		expect(
			await env.oauth.authenticate(bearer(env.second.access_token), {
				resource,
			}),
		).not.toBeNull();
	});
});
