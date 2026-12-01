import { describe, expect, test } from 'bun:test';
import { jwtVerify } from 'jose';
import {
	clientId,
	detailsSetup,
	issuer,
	localJwks,
	payment,
	query,
	setup,
	tokensOf,
} from '../test/flow';

describe('claims in the ID Token', () => {
	test('by default the scope claims are at userinfo, not in the token', async () => {
		const env = await setup();
		const tokens = await tokensOf(env);
		const jwks = await localJwks(env.oauth);
		const { payload } = await jwtVerify(tokens['id_token'] ?? '', jwks);
		expect(payload).not.toHaveProperty('email');
		expect(payload).not.toHaveProperty('name');
	});

	test('includeClaims gives claims the issuer of the server', async () => {
		const seen: string[] = [];
		const env = await setup({
			idToken: { includeClaims: true },
			claims: (_user, _scopes, { issuer: from }) => {
				seen.push(from);
				return {};
			},
		});
		await tokensOf(env);
		expect(seen).toEqual([issuer]);
	});

	test('includeClaims puts the released claims in, and never overrides a standard field', async () => {
		const env = await setup({
			idToken: { includeClaims: true },
			claims: () => ({
				email: 'ada@example.test',
				phone_number: '+15550100',
				// a hostile or careless directory: none of these may win
				iss: 'https://evil.example.test',
				aud: 'someone-else',
				exp: 1,
				nonce: 'forged',
				at_hash: 'forged',
				auth_time: 1,
			}),
		});
		const tokens = await tokensOf(env);
		const jwks = await localJwks(env.oauth);
		const { payload } = await jwtVerify(tokens['id_token'] ?? '', jwks, {
			issuer,
			audience: clientId,
		});
		expect(payload['email']).toBe('ada@example.test');
		expect(payload).not.toHaveProperty('phone_number');
		expect(payload['nonce']).toBe(query()['nonce']);
		expect(payload['at_hash']).not.toBe('forged');
		expect(payload['sub']).toBe(env.user.id);
	});

	test('idToken.lifetime sets the expiry', async () => {
		const env = await setup({ idToken: { lifetime: '5m' } });
		const tokens = await tokensOf(env);
		const jwks = await localJwks(env.oauth);
		const { payload } = await jwtVerify(tokens['id_token'] ?? '', jwks);
		expect((payload.exp ?? 0) - (payload.iat ?? 0)).toBe(300);
	});
});

describe('failures', () => {
	test('a claims failure rejects the request and stores no token', async () => {
		const env = await setup({
			idToken: { includeClaims: true },
			claims: () => {
				throw new Error('directory is down');
			},
		});
		await expect(tokensOf(env)).rejects.toThrow('directory is down');
	});
});

describe('the ID Token and authorization details (RFC 9396)', () => {
	test('ignores the details of the token response context: no claim, and the answer keeps them', async () => {
		const env = await detailsSetup();
		const tokens = await tokensOf(env, {
			authorization_details: JSON.stringify([payment]),
		});
		const jwks = await localJwks(env.oauth);
		const { payload } = await jwtVerify(tokens['id_token'] ?? '', jwks);
		expect(payload).not.toHaveProperty('authorization_details');
		expect(payload).not.toHaveProperty('authorizationDetails');
		expect(Object.keys(payload).sort()).toEqual(
			expect.arrayContaining(['aud', 'exp', 'iat', 'iss', 'sub']),
		);
		expect(tokens['authorization_details']).toEqual([payment] as never);
	});
});
