import { describe, expect, it } from 'bun:test';
import { decodeJwt, decodeProtectedHeader, importJWK, SignJWT } from 'jose';
import { bearer, clientId, issuer, refused, resource } from '../../test/flow';
import { generateSigningKey } from '../keys/generate';
import { hashOAuthSecret } from '../secrets';
import { createOAuthServer } from '../server/create';
import { issueJwt, jwtSetup } from './jwt.fixtures';

describe('JWT access tokens (RFC 9068)', () => {
	it('signs with typ at+jwt and the kid of the current key', async () => {
		const env = await jwtSetup();
		const { tokens } = await issueJwt(env);
		const current = (await env.keys.findKeys(env.clock.now())).find(
			(k) => k.status === 'current',
		);
		expect(decodeProtectedHeader(tokens.access_token)).toEqual({
			alg: 'ES256',
			typ: 'at+jwt',
			kid: current?.kid as string,
		});
	});

	it('carries iss, sub, aud, client_id, scope, jti, exp and iat', async () => {
		const env = await jwtSetup();
		const { tokens } = await issueJwt(env);
		const claims = decodeJwt(tokens.access_token);
		const now = Math.floor(env.clock.now().getTime() / 1000);
		expect(claims).toEqual({
			iss: issuer,
			sub: env.user.id,
			aud: resource,
			client_id: clientId,
			scope: 'read',
			jti: expect.any(String),
			iat: now,
			exp: now + 3600,
		});
		expect(tokens.expires_in).toBe(3600);
	});

	it('gives each token its own jti', async () => {
		const env = await jwtSetup();
		const a = decodeJwt((await issueJwt(env)).tokens.access_token).jti;
		const b = decodeJwt((await issueJwt(env)).tokens.access_token).jti;
		expect(a).not.toBe(b);
	});

	it('signs with EdDSA when the key is EdDSA', async () => {
		const env = await jwtSetup({}, 'EdDSA');
		const { tokens } = await issueJwt(env);
		expect(decodeProtectedHeader(tokens.access_token).alg).toBe('EdDSA');
		expect(
			await env.oauth.authenticate(bearer(tokens.access_token), { resource }),
		).not.toBeNull();
	});

	it('keeps the hash of the JWT in the store and the refresh token opaque', async () => {
		const env = await jwtSetup();
		const { tokens } = await issueJwt(env);
		const record = await env.store.findAccessToken(
			hashOAuthSecret(tokens.access_token),
		);
		expect(record?.clientId).toBe(clientId);
		expect(tokens.refresh_token.split('.')).toHaveLength(1);
	});

	it('refresh issues a new JWT with the narrowed scope', async () => {
		const env = await jwtSetup();
		const { tokens } = await issueJwt(env);
		env.clock.advance(1000);
		const next = await env.oauth.exchange({
			grant_type: 'refresh_token',
			refresh_token: tokens.refresh_token,
			client_id: clientId,
			resource,
		});
		expect(decodeJwt(next.access_token)['scope']).toBe('read');
		expect(next.access_token).not.toBe(tokens.access_token);
	});

	describe('authenticate', () => {
		it('accepts a valid JWT', async () => {
			const env = await jwtSetup();
			const { tokens, grantId } = await issueJwt(env);
			expect(
				await env.oauth.authenticate(bearer(tokens.access_token), { resource }),
			).toEqual({
				userId: env.user.id,
				clientId,
				clientName: 'Example client',
				grantId,
				scopes: ['read'],
				authorizationDetails: [],
				bound: null,
				jkt: null,
			});
		});

		it('refuses a revoked JWT although its signature holds', async () => {
			const env = await jwtSetup();
			const { tokens } = await issueJwt(env);
			await env.oauth.revoke({
				token: tokens.access_token,
				client_id: clientId,
			});
			expect(
				await env.oauth.authenticate(bearer(tokens.access_token), { resource }),
			).toBeNull();
		});

		it('refuses an expired JWT', async () => {
			const env = await jwtSetup();
			const { tokens } = await issueJwt(env);
			env.clock.advance(3600_000);
			expect(
				await env.oauth.authenticate(bearer(tokens.access_token), { resource }),
			).toBeNull();
		});

		it('refuses a JWT with a tampered signature', async () => {
			const env = await jwtSetup();
			const { tokens } = await issueJwt(env);
			const [head, body, signature] = tokens.access_token.split('.');
			const flipped = `${signature?.slice(0, -2)}${signature?.endsWith('AA') ? 'BB' : 'AA'}`;
			expect(
				await env.oauth.authenticate(bearer(`${head}.${body}.${flipped}`), {
					resource,
				}),
			).toBeNull();
		});

		it('refuses a JWT signed by a key it does not publish (unknown kid)', async () => {
			const env = await jwtSetup();
			const stranger = await generateSigningKey({
				alg: 'ES256',
				status: 'current',
				now: env.clock.now(),
				activateAt: env.clock.now(),
			});
			const forged = await new SignJWT({
				client_id: clientId,
				scope: 'read',
			})
				.setProtectedHeader({ alg: 'ES256', typ: 'at+jwt', kid: stranger.kid })
				.setIssuer(issuer)
				.setSubject(env.user.id)
				.setAudience(resource)
				.setJti('forged')
				.setIssuedAt(env.clock.now())
				.setExpirationTime(new Date(env.clock.now().getTime() + 60_000))
				.sign(await importJWK({ ...stranger.privateJwk }, 'ES256'));
			expect(
				await env.oauth.authenticate(bearer(forged), { resource }),
			).toBeNull();
		});

		it('refuses a token whose typ is not at+jwt', async () => {
			const env = await jwtSetup();
			const { tokens } = await issueJwt(env);
			const [, body, signature] = tokens.access_token.split('.');
			const head = Buffer.from(
				JSON.stringify({
					...decodeProtectedHeader(tokens.access_token),
					typ: 'JWT',
				}),
			).toString('base64url');
			expect(
				await env.oauth.authenticate(bearer(`${head}.${body}.${signature}`), {
					resource,
				}),
			).toBeNull();
		});

		it('refuses a JWT for another resource', async () => {
			const env = await jwtSetup();
			const { tokens } = await issueJwt(env);
			expect(
				await env.oauth.authenticate(bearer(tokens.access_token), {
					resource: 'https://api.example.test/other',
				}),
			).toBeNull();
		});

		it('rejects, never answers null, when the key store fails', async () => {
			const env = await jwtSetup();
			const { tokens } = await issueJwt(env);
			const failing = {
				...env.keys,
				findPublicKeys: () => Promise.reject(new Error('down')),
			};
			const broken = createOAuthServer({
				auth: env.auth,
				store: env.store,
				issuer,
				resources: { [resource]: { scopes: ['read', 'write'] } },
				clock: env.clock,
				accessTokens: { format: 'jwt', keys: failing },
			});
			expect(
				await refused(
					broken.authenticate(bearer(tokens.access_token), { resource }),
				),
			).toMatchObject({ message: 'down' });
		});
	});
});
