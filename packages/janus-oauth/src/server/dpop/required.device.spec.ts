import { describe, expect, it } from 'bun:test';
import {
	deviceParams,
	deviceSetup,
	pollParams,
	upsertDeviceClient,
} from '../../../test/device';
import { refused } from '../../../test/flow';
import { dpopClock, dpopOf, holder } from './endpoint-proof.fixtures';

async function deviceEnv(
	dpop: { required?: boolean },
	client: { dpopBoundAccessTokens?: boolean },
) {
	const { clock, replay } = dpopClock();
	const env = await deviceSetup({ clock, dpop: { replay, ...dpop } });
	await upsertDeviceClient(env.store, env.clock, client);
	const key = await holder(clock.now());
	const asked = async () => {
		const request = await env.oauth.authorizeDevice(deviceParams(), null);
		await env.oauth.approveDevice(env.user, request.user_code);
		env.clock.advance(6_000);
		return request.device_code;
	};
	return { ...env, clock, key, asked };
}

describe('token endpoint DPoP: requirement on the device grant', () => {
	for (const [name, dpop, client] of [
		['the server', { required: true }, {}],
		['the client', {}, { dpopBoundAccessTokens: true }],
	] as const) {
		it(`refuses a poll without a proof when ${name} requires it`, async () => {
			const env = await deviceEnv(dpop, client);
			const code = await env.asked();
			expect(
				await refused(env.oauth.exchangeDeviceCode(pollParams(code), null)),
			).toMatchObject({ code: 'invalid_dpop_proof' });
			const answer = await env.oauth.exchangeDeviceCode(
				pollParams(code),
				null,
				dpopOf(await env.key.sign({ iat: env.clock.now().getTime() / 1000 })),
			);
			expect(answer.token_type).toBe('DPoP');
		});
	}

	it('allows Bearer when neither requires it', async () => {
		const env = await deviceEnv({}, { dpopBoundAccessTokens: false });
		const answer = await env.oauth.exchangeDeviceCode(
			pollParams(await env.asked()),
			null,
		);
		expect(answer.token_type).toBe('Bearer');
	});
});

describe('token endpoint DPoP: per-client requirement on the device grant', () => {
	it('lets the exempted client poll without a proof', async () => {
		const { clock, replay } = dpopClock();
		const env = await deviceSetup({
			clock,
			dpop: { replay, required: () => false },
		});
		await upsertDeviceClient(env.store, env.clock, {});
		const request = await env.oauth.authorizeDevice(deviceParams(), null);
		await env.oauth.approveDevice(env.user, request.user_code);
		env.clock.advance(6_000);
		const answer = await env.oauth.exchangeDeviceCode(
			pollParams(request.device_code),
			null,
		);
		expect(answer.token_type).toBe('Bearer');
	});

	it('refuses the client the predicate names', async () => {
		const { clock, replay } = dpopClock();
		const env = await deviceSetup({
			clock,
			dpop: { replay, required: () => true },
		});
		await upsertDeviceClient(env.store, env.clock, {});
		const request = await env.oauth.authorizeDevice(deviceParams(), null);
		await env.oauth.approveDevice(env.user, request.user_code);
		env.clock.advance(6_000);
		expect(
			await refused(
				env.oauth.exchangeDeviceCode(pollParams(request.device_code), null),
			),
		).toMatchObject({ code: 'invalid_dpop_proof' });
	});
});
