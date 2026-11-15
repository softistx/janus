import { describe, expect, it } from 'bun:test';
import { resource } from '../../test/flow';
import { deviceParams, pollParams } from '../server/device/device.fixtures';
import { deviceWire } from './endpoints.device.fixtures';

describe('device grant at the token endpoint', () => {
	it('never puts a device_code in an error body or in what onError receives', async () => {
		const { endpoints, post, errors } = await deviceWire();
		const asked = (await (
			await endpoints.deviceAuthorization?.(
				post('/device_authorization', deviceParams()),
			)
		)?.json()) as { device_code: string };
		const bodies = [
			await endpoints.token(
				post('/token', pollParams(asked.device_code, { resource })),
			),
			await endpoints.token(
				post('/token', pollParams(asked.device_code, { resource })),
			),
			await endpoints.token(
				post('/token', pollParams(asked.device_code, { client_id: 'nobody' })),
			),
		];
		const texts = await Promise.all(bodies.map((r) => r.text()));
		expect(errors.length).toBeGreaterThan(0);
		for (const text of [...texts, ...errors]) {
			expect(text).not.toContain(asked.device_code);
		}
	});

	it('polls until approved: authorization_pending, slow_down, then tokens', async () => {
		const { endpoints, post, oauth, user, clock } = await deviceWire();
		const asked = (await (
			await endpoints.deviceAuthorization?.(
				post('/device_authorization', deviceParams()),
			)
		)?.json()) as { device_code: string; user_code: string };
		const poll = async () => {
			const response = await endpoints.token(
				post('/token', pollParams(asked.device_code, { resource })),
			);
			return { response, body: (await response.json()) as unknown };
		};

		const pending = await poll();
		expect(pending.response.status).toBe(400);
		expect(pending.response.headers.get('cache-control')).toBe('no-store');
		expect(pending.body).toMatchObject({ error: 'authorization_pending' });

		const tooFast = await poll();
		expect(tooFast.response.status).toBe(400);
		expect(tooFast.body).toMatchObject({ error: 'slow_down' });

		await oauth.approveDevice(user, asked.user_code);
		clock.advance(11_000);
		const done = await poll();
		expect(done.response.status).toBe(200);
		expect(done.body).toMatchObject({
			token_type: 'Bearer',
			scope: 'read write',
		});
		expect(done.body).toHaveProperty('access_token');

		const again = await poll();
		expect(again.response.status).toBe(400);
		expect(again.body).toHaveProperty('error');
	});

	it('answers expired_token and access_denied as RFC 8628 §3.5 names them', async () => {
		const { endpoints, post, oauth, clock } = await deviceWire();
		const ask = async () =>
			(await (
				await endpoints.deviceAuthorization?.(
					post('/device_authorization', deviceParams()),
				)
			)?.json()) as { device_code: string; user_code: string };
		const poll = async (code: string) =>
			(await (
				await endpoints.token(post('/token', pollParams(code, { resource })))
			).json()) as { error: string };

		const denied = await ask();
		await oauth.denyDevice(denied.user_code);
		clock.advance(6_000);
		expect((await poll(denied.device_code)).error).toBe('access_denied');

		const lapsed = await ask();
		clock.advance(601_000);
		expect((await poll(lapsed.device_code)).error).toBe('expired_token');
	});
});
