import { describe, expect, it } from 'bun:test';
import { decodeJwt } from 'jose';
import { deviceParams, deviceSetup, pollParams } from '../../test/device';
import {
	ada,
	bearer,
	clientId,
	codeOf,
	query,
	refreshOf,
	refused,
	resource,
	setup,
	tokenRequest,
} from '../../test/flow';
import { jwtSetup } from '../jwt/jwt.fixtures';
import type { AccessTokenClaimsContext } from '../jwt/sign';
import { hashOAuthSecret } from '../secrets';
import { OAuthError } from './errors';
import type { OAuthTokenResponseContext } from './token-response';

const aged = (maxAge = '300') => query({ max_age: maxAge });

/** A server, one user and their signed-in session, which the approval would otherwise date the token by. */
async function session(overrides: Parameters<typeof setup>[0] = {}) {
	const env = setup(overrides);
	await env.ready;
	const user = await env.auth.create(ada);
	const { token } = await env.auth.signInProven(user.id);
	const current = await env.auth.authenticate(bearer(token));
	if (current === null) throw new Error('no session');
	return { ...env, user, current };
}

describe('authTime: null, the authentication time is unknown', () => {
	it('records none on the code, the tokens or a refresh, whatever the session says', async () => {
		const seen: OAuthTokenResponseContext[] = [];
		const env = await session({
			tokenResponse: (context) => {
				seen.push(context);
				return undefined;
			},
		});
		const { requestId } = await env.oauth.authorize(query());
		const { redirectTo } = await env.oauth.approve(env.current, requestId, {
			authTime: null,
		});
		const code = codeOf(redirectTo);
		const tokens = await env.oauth.exchange(tokenRequest(code));
		const next = await env.oauth.exchange({
			grant_type: 'refresh_token',
			refresh_token: tokens.refresh_token,
			client_id: clientId,
		});
		for (const record of [
			await env.store.findAccessToken(hashOAuthSecret(tokens.access_token)),
			await env.store.findRefreshToken(hashOAuthSecret(refreshOf(tokens))),
			await env.store.findAccessToken(hashOAuthSecret(next.access_token)),
		]) {
			expect(record).not.toBeNull();
			expect(record).not.toHaveProperty('authTime');
		}
		const replayed = await env.store.consumeOAuthCode(
			hashOAuthSecret(code),
			env.clock.now(),
		);
		expect(replayed).not.toHaveProperty('code.authTime');
		expect(seen).toHaveLength(2);
		for (const context of seen) {
			expect(context).not.toHaveProperty('authTime');
		}
	});

	it('gives the access token claims hook no authTime', async () => {
		const seen: AccessTokenClaimsContext[] = [];
		const env = await jwtSetup({}, 'ES256', (context) => {
			seen.push(context);
			return context.authTime === undefined
				? undefined
				: { auth_time: context.authTime.getTime() / 1000 };
		});
		const { token } = await env.auth.signInProven(env.user.id);
		const current = await env.auth.authenticate(bearer(token));
		if (current === null) throw new Error('no session');
		const { requestId } = await env.oauth.authorize(query());
		const { redirectTo } = await env.oauth.approve(current, requestId, {
			authTime: null,
		});
		const tokens = await env.oauth.exchangeCode(
			tokenRequest(codeOf(redirectTo)),
		);
		expect(seen).toHaveLength(1);
		expect(seen[0]).not.toHaveProperty('authTime');
		expect(decodeJwt(tokens.access_token)).not.toHaveProperty('auth_time');
	});

	it('records none on a device approval and its tokens', async () => {
		const env = await deviceSetup();
		const { token } = await env.auth.signInProven(env.user.id);
		const current = await env.auth.authenticate(bearer(token));
		if (current === null) throw new Error('no session');
		const asked = await env.oauth.authorizeDevice(deviceParams());
		await env.oauth.approveDevice(current, asked.user_code, {
			authTime: null,
		});
		const tokens = await env.oauth.exchangeDeviceCode(
			pollParams(asked.device_code),
		);
		const record = await env.store.findAccessToken(
			hashOAuthSecret(tokens.access_token),
		);
		expect(record).not.toBeNull();
		expect(record).not.toHaveProperty('authTime');
	});
});

describe('authTime: null on a request that asked for max_age', () => {
	for (const maxAge of ['300', '0']) {
		it(`refuses max_age=${maxAge}, consumes nothing and leaves it deniable`, async () => {
			const env = await session();
			const { requestId } = await env.oauth.authorize(aged(maxAge));
			const error = await refused(
				env.oauth.approve(env.current, requestId, { authTime: null }),
			);
			expect(error).toBeInstanceOf(OAuthError);
			expect(error).toMatchObject({
				code: 'unmet_authentication_requirements',
				status: 400,
				redirectTo: undefined,
			});
			expect(await env.store.listUserGrants(env.user.id)).toHaveLength(0);
			expect(await env.oauth.request(requestId)).not.toBeNull();

			const denied = await env.oauth.deny(requestId, {
				error: 'unmet_authentication_requirements',
			});
			expect(new URL(denied.redirectTo).searchParams.get('error')).toBe(
				'unmet_authentication_requirements',
			);
		});
	}

	it('refuses it for a bare user too', async () => {
		const env = await session();
		const { requestId } = await env.oauth.authorize(aged());
		expect(
			await refused(env.oauth.approve(env.user, requestId, { authTime: null })),
		).toMatchObject({ code: 'unmet_authentication_requirements' });
		expect(await env.oauth.request(requestId)).not.toBeNull();
	});

	it('leaves the standing grant and its tokens alone, even for a narrower consent', async () => {
		const env = await session();
		const first = await env.oauth.authorize(query());
		const approved = await env.oauth.approve(env.current, first.requestId);
		const tokens = await env.oauth.exchange(
			tokenRequest(codeOf(approved.redirectTo)),
		);
		const second = await env.oauth.authorize(aged());
		await refused(
			env.oauth.approve(env.current, second.requestId, {
				authTime: null,
				scopes: ['read'],
			}),
		);
		expect(
			await env.oauth.authenticate(bearer(tokens.access_token), { resource }),
		).not.toBeNull();
	});

	it('approves with a known time: the session one by default, or the one given', async () => {
		const env = await session();
		const given = new Date(Date.UTC(2026, 10, 2));
		for (const [options, expected] of [
			[{}, env.current.session.authenticatedAt],
			[{ authTime: given }, given],
		] as const) {
			const { requestId } = await env.oauth.authorize(aged());
			const { redirectTo } = await env.oauth.approve(
				env.current,
				requestId,
				options,
			);
			const tokens = await env.oauth.exchange(tokenRequest(codeOf(redirectTo)));
			expect(
				await env.store.findAccessToken(hashOAuthSecret(tokens.access_token)),
			).toMatchObject({ authTime: expected });
		}
	});
});
