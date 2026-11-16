import { describe, expect, it } from 'bun:test';
import {
	deviceParams,
	deviceSetup,
	pollParams,
	upsertDeviceClient,
} from '../../../test/device';
import { query, redirectUri, refreshOf, refused } from '../../../test/flow';
import { DEVICE_GRANT } from '../../store/types';
import type { OAuthError } from '../errors';

const code = (error: unknown) => (error as OAuthError).code;

async function deviceTokens(grantTypes: Parameters<typeof deviceSetup>[1]) {
	const env = await deviceSetup({}, grantTypes);
	const asked = await env.oauth.authorizeDevice(deviceParams());
	await env.oauth.approveDevice(env.user, asked.user_code);
	env.clock.advance(6_000);
	const tokens = await env.oauth.exchangeDeviceCode(
		pollParams(asked.device_code),
	);
	return { ...env, tokens };
}

const refresh = (token: string) => ({
	grant_type: 'refresh_token',
	refresh_token: token,
	client_id: 'device-1',
});

describe('device client: the grantTypes list is taken as written', () => {
	it('a device-only client gets a refresh token it cannot redeem: unauthorized_client', async () => {
		const { oauth, tokens } = await deviceTokens([DEVICE_GRANT]);
		expect(tokens.refresh_token).toBeString();
		expect(
			code(await refused(oauth.exchange(refresh(refreshOf(tokens))))),
		).toBe('unauthorized_client');
	});

	it('a device client that also lists refresh_token refreshes', async () => {
		const { oauth, tokens } = await deviceTokens([
			DEVICE_GRANT,
			'refresh_token',
		]);
		const next = await oauth.exchange(refresh(refreshOf(tokens)));
		expect(next.access_token).toBeString();
	});

	it('a device-only client with a redirect URI cannot start the authorization code flow', async () => {
		const { oauth, store, clock } = await deviceSetup();
		await upsertDeviceClient(store, clock, { redirectUris: [redirectUri] });
		const error = await refused(
			oauth.authorize(query({ client_id: 'device-1' })),
		);
		expect(error).toMatchObject({ code: 'unauthorized_client' });
	});
});
