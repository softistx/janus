import { describe, expect, it } from 'bun:test';
import {
	deviceParams,
	deviceSetup,
	pollParams,
	upsertDeviceClient,
} from '../../../test/device';
import { confidentialSecret, refreshOf, refused } from '../../../test/flow';
import { hashOAuthSecret } from '../../secrets';
import { DEVICE_GRANT } from '../../store/types';
import { dpopClock, dpopOf, holder } from './endpoint-proof.fixtures';

async function deviceDpop() {
	const { clock, replay } = dpopClock();
	const env = await deviceSetup({ clock, dpop: { replay } }, [
		DEVICE_GRANT,
		'refresh_token',
	]);
	const key = await holder(clock.now());
	const asked = async (id = 'device-1') => {
		const request = await env.oauth.authorizeDevice(
			deviceParams({ client_id: id }),
			id === 'device-1'
				? null
				: { clientId: id, clientSecret: confidentialSecret },
		);
		await env.oauth.approveDevice(env.user, request.user_code);
		env.clock.advance(6_000);
		return request.device_code;
	};
	return { ...env, clock, key, asked };
}

describe('token endpoint DPoP: device grant', () => {
	it('binds the access token and a public client refresh token', async () => {
		const env = await deviceDpop();
		const answer = await env.oauth.exchangeDeviceCode(
			pollParams(await env.asked()),
			null,
			dpopOf(await env.key.sign({ iat: env.clock.now().getTime() / 1000 })),
		);
		expect(answer.token_type).toBe('DPoP');
		const access = await env.store.findAccessToken(
			hashOAuthSecret(answer.access_token),
		);
		const refresh = await env.store.findRefreshToken(
			hashOAuthSecret(refreshOf(answer)),
		);
		expect(access?.jkt).toBe(env.key.jkt);
		expect(refresh?.jkt).toBe(env.key.jkt);
	});

	it('leaves a confidential client refresh token unbound', async () => {
		const env = await deviceDpop();
		await upsertDeviceClient(env.store, env.clock, {
			id: 'device-secret',
			tokenEndpointAuthMethod: 'client_secret_basic',
			secretHash: hashOAuthSecret(confidentialSecret),
			grantTypes: [DEVICE_GRANT, 'refresh_token'],
		});
		const answer = await env.oauth.exchangeDeviceCode(
			pollParams(await env.asked('device-secret'), {
				client_id: 'device-secret',
			}),
			{ clientId: 'device-secret', clientSecret: confidentialSecret },
			dpopOf(await env.key.sign({ iat: env.clock.now().getTime() / 1000 })),
		);
		expect(answer.token_type).toBe('DPoP');
		const refresh = await env.store.findRefreshToken(
			hashOAuthSecret(refreshOf(answer)),
		);
		expect(refresh).not.toHaveProperty('jkt');
	});

	it('a bad proof leaves the poll unconsumed', async () => {
		const env = await deviceDpop();
		const deviceCode = await env.asked();
		expect(
			await refused(
				env.oauth.exchangeDeviceCode(
					pollParams(deviceCode),
					null,
					dpopOf('not-a-proof'),
				),
			),
		).toMatchObject({ code: 'invalid_dpop_proof' });
		const answer = await env.oauth.exchangeDeviceCode(pollParams(deviceCode));
		expect(answer.token_type).toBe('Bearer');
	});
});
