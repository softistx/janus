import { describe, expect, test } from 'bun:test';
import { decodeProtectedHeader, jwtVerify } from 'jose';
import { ready, uri } from '../../test/backchannel';
import { clientId, issuer, localJwks } from '../../test/flow';
import { BACKCHANNEL_LOGOUT_EVENT } from './token';

describe('backchannelLogout: the logout token', () => {
	test('is a logout+jwt signed by the issuer with the claims of §2.4 and no nonce', async () => {
		const env = await ready([200]);
		const [result] = await env.oidc.backchannelLogout(env.oauth, {
			subject: env.user.id,
			sid: 'sid-1',
			clientIds: [clientId],
		});
		expect(result).toEqual({
			clientId,
			outcome: 'delivered',
			attempts: 1,
			status: 200,
		});
		const [sent] = env.sent;
		expect(sent?.url).toBe(uri);
		expect(decodeProtectedHeader(sent?.token ?? '').typ).toBe('logout+jwt');
		const { payload } = await jwtVerify(
			sent?.token ?? '',
			await localJwks(env.oauth),
			{ issuer, audience: clientId, typ: 'logout+jwt' },
		);
		expect(payload.sub).toBe(env.user.id);
		expect(payload['sid']).toBe('sid-1');
		expect(payload['events']).toEqual({ [BACKCHANNEL_LOGOUT_EVENT]: {} });
		expect(payload['nonce']).toBeUndefined();
		expect(payload.jti).toBeString();
		const now = Math.floor(Date.now() / 1000);
		expect(payload.iat).toBeGreaterThan(now - 5);
		expect((payload.exp ?? 0) - (payload.iat ?? 0)).toBe(120);
	});

	test('posts a form with no redirect following, and a different jti each time', async () => {
		const env = await ready([200]);
		const request = { subject: env.user.id, clientIds: [clientId] };
		await env.oidc.backchannelLogout(env.oauth, request);
		await env.oidc.backchannelLogout(env.oauth, request);
		const [first, second] = env.sent;
		expect(first?.init.method).toBe('POST');
		expect(first?.init.redirect).toBe('manual');
		expect(new Headers(first?.init.headers).get('content-type')).toBe(
			'application/x-www-form-urlencoded',
		);
		const jti = async (token?: string) =>
			(await jwtVerify(token ?? '', await localJwks(env.oauth))).payload.jti;
		expect(await jti(first?.token)).not.toBe(await jti(second?.token));
	});

	test('omits sid when none is given, and honours tokenLifetime', async () => {
		const env = await ready([200], undefined, { tokenLifetime: '30s' });
		await env.oidc.backchannelLogout(env.oauth, {
			subject: env.user.id,
			clientIds: [clientId],
		});
		const { payload } = await jwtVerify(
			env.sent[0]?.token ?? '',
			await localJwks(env.oauth),
		);
		expect(payload['sid']).toBeUndefined();
		expect((payload.exp ?? 0) - (payload.iat ?? 0)).toBe(30);
	});
});
