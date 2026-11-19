import { describe, expect, it } from 'bun:test';
import { decodeJwt } from 'jose';
import {
	bearer,
	clientId,
	codeOf,
	query,
	resource,
	setup,
	tokenRequest,
	withRefresh,
} from '../../test/flow';
import { createMemorySigningKeys } from '../keys/memory';
import { issueJwt, jwtSetup } from './jwt.fixtures';
import {
	type AccessTokenClaimsContext,
	RESERVED_ACCESS_TOKEN_CLAIMS,
} from './sign';

const roles = ['admin', 'editor'];
const fixedClaims = { roles, tenant: 't1' };

describe('accessTokens.claims hook', () => {
	it('merges the claims into the JWT and passes the token context', async () => {
		const seen: AccessTokenClaimsContext[] = [];
		const env = await jwtSetup({}, 'ES256', (context) => {
			seen.push(context);
			return fixedClaims;
		});
		const { tokens } = await issueJwt(env);
		const payload = decodeJwt(tokens.access_token);
		expect(payload['roles']).toEqual(roles);
		expect(payload['tenant']).toBe('t1');
		expect(payload['client_id']).toBe(clientId);
		expect(payload.aud).toBe(resource);
		expect(seen).toEqual([
			{
				subject: env.user.id,
				clientId,
				scopes: ['read'],
				audience: resource,
				authorizationDetails: [],
			},
		]);
		expect(
			await env.oauth.authenticate(bearer(tokens.access_token), { resource }),
		).not.toBeNull();
	});

	it('awaits an async hook and accepts nothing as no claims', async () => {
		const env = await jwtSetup({}, 'ES256', async () => undefined);
		const payload = decodeJwt((await issueJwt(env)).tokens.access_token);
		expect(Object.keys(payload).sort()).toEqual(
			['aud', 'client_id', 'exp', 'iat', 'iss', 'jti', 'scope', 'sub'].sort(),
		);
		const viaAsync = await jwtSetup({}, 'ES256', async () => ({ roles }));
		expect(
			decodeJwt((await issueJwt(viaAsync)).tokens.access_token)['roles'],
		).toEqual(roles);
	});

	it('runs again on refresh, so a claim follows the user', async () => {
		let current = ['viewer'];
		const env = await jwtSetup({}, 'ES256', () => ({ roles: current }));
		const { tokens } = await issueJwt(env);
		expect(decodeJwt(tokens.access_token)['roles']).toEqual(['viewer']);
		current = ['admin'];
		env.clock.advance(1000);
		const refreshed = await env.oauth.exchange({
			grant_type: 'refresh_token',
			refresh_token: tokens.refresh_token,
			client_id: clientId,
			resource,
		});
		expect(decodeJwt(refreshed.access_token)['roles']).toEqual(['admin']);
	});

	for (const name of RESERVED_ACCESS_TOKEN_CLAIMS) {
		it(`refuses the reserved claim '${name}' and stores no token`, async () => {
			const env = await jwtSetup({}, 'ES256', () => ({ [name]: 'forged' }));
			await expect(issueJwt(env)).rejects.toThrow(
				new TypeError(
					`createOAuthServer: accessTokens.claims cannot set the reserved claim '${name}'`,
				),
			);
		});
	}

	it('stores no token when the hook is refused, and keeps the refresh token on refresh', async () => {
		let fail = false;
		const env = await jwtSetup({}, 'ES256', () =>
			fail ? { sub: 'forged' } : { roles },
		);
		const { tokens } = await issueJwt(env);
		fail = true;
		env.clock.advance(1000);
		const refresh = {
			grant_type: 'refresh_token',
			refresh_token: tokens.refresh_token,
			client_id: clientId,
			resource,
		};
		await expect(env.oauth.exchange(refresh)).rejects.toThrow(TypeError);
		fail = false;
		const next = await env.oauth.exchange(refresh);
		expect(decodeJwt(next.access_token)['roles']).toEqual(roles);
	});

	it('drops a reserved claim that is only inherited, never reaching the payload', async () => {
		const env = await jwtSetup({}, 'ES256', () =>
			Object.create(
				{ sub: 'inherited' },
				{ roles: { value: roles, enumerable: true } },
			),
		);
		const payload = decodeJwt((await issueJwt(env)).tokens.access_token);
		expect(payload.sub).toBe(env.user.id);
		expect(payload['roles']).toEqual(roles);
	});

	it('refuses a reserved claim from a parsed JSON object', async () => {
		const env = await jwtSetup({}, 'ES256', () =>
			JSON.parse('{"sub":"someone-else"}'),
		);
		await expect(issueJwt(env)).rejects.toThrow(TypeError);
	});

	it('refuses a hook that returns a non-object, and lets a throwing hook reject', async () => {
		const bad = await jwtSetup({}, 'ES256', () => 'roles' as never);
		await expect(issueJwt(bad)).rejects.toThrow(
			'accessTokens.claims must return an object or nothing',
		);
		const boom = await jwtSetup({}, 'ES256', () => {
			throw new Error('lookup failed');
		});
		await expect(issueJwt(boom)).rejects.toThrow('lookup failed');
	});

	it('is not part of introspection, which keeps its fixed fields', async () => {
		const env = await jwtSetup({}, 'ES256', () => fixedClaims);
		const { tokens } = await issueJwt(env);
		const answer = await env.oauth.introspect({ token: tokens.access_token });
		expect(answer.active).toBe(true);
		expect(answer).not.toHaveProperty('roles');
	});

	it('is refused at wiring without format jwt, or when not a function', () => {
		const keys = createMemorySigningKeys();
		expect(() =>
			// biome-ignore lint/suspicious/noExplicitAny: the point is a value the types refuse
			setup({ accessTokens: { format: 'opaque', claims: () => ({}) } } as any),
		).toThrow("accessTokens.claims needs format 'jwt'");
		expect(() =>
			// biome-ignore lint/suspicious/noExplicitAny: the point is a value the types refuse
			setup({ accessTokens: { format: 'jwt', keys, claims: {} } } as any),
		).toThrow('accessTokens.claims must be a function');
	});

	it("gives the hook the grant's authTime, acr and amr, on issue and on refresh", async () => {
		const seen: AccessTokenClaimsContext[] = [];
		const env = await jwtSetup({}, 'ES256', (context) => {
			seen.push(context);
			return {
				acr: context.acr,
				amr: context.amr,
				auth_time: context.authTime
					? Math.floor(context.authTime.getTime() / 1000)
					: undefined,
			};
		});
		const authTime = new Date(env.clock.now().getTime() - 60_000);
		const { requestId } = await env.oauth.authorize(query());
		const { redirectTo } = await env.oauth.approve(env.user, requestId, {
			scopes: ['read'],
			authTime,
			amr: ['pwd', 'otp'],
			acr: 'urn:example:mfa',
		});
		const tokens = withRefresh(
			await env.oauth.exchangeCode(tokenRequest(codeOf(redirectTo))),
		);
		const payload = decodeJwt(tokens.access_token);
		expect(payload['acr']).toBe('urn:example:mfa');
		expect(payload['amr']).toEqual(['pwd', 'otp']);
		expect(payload['auth_time']).toBe(Math.floor(authTime.getTime() / 1000));
		env.clock.advance(1000);
		const refreshed = await env.oauth.exchange({
			grant_type: 'refresh_token',
			refresh_token: tokens.refresh_token,
			client_id: clientId,
			resource,
		});
		expect(decodeJwt(refreshed.access_token)['acr']).toBe('urn:example:mfa');
		expect(seen.at(-1)?.amr).toEqual(['pwd', 'otp']);
	});
});
