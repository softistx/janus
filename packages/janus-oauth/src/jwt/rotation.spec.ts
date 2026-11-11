import { describe, expect, it } from 'bun:test';
import { decodeProtectedHeader } from 'jose';
import {
	ada,
	bearer,
	codeOf,
	query,
	refused,
	resource,
	setup,
	tokenRequest,
} from '../../test/flow';
import { generateSigningKey } from '../keys/generate';
import { createMemorySigningKeys } from '../keys/memory';
import { rotateSigningKeys } from '../keys/rotate';
import { issueJwt, jwtSetup } from './jwt.fixtures';

describe('JWT access tokens: keys and defaults', () => {
	describe('key rotation', () => {
		it('signs with findCurrentKey alone: a findKeys that throws does not stop issuance', async () => {
			const env = await jwtSetup();
			env.keys.findKeys = async () => {
				throw new Error('findKeys must not be called to sign');
			};
			const { tokens } = await issueJwt(env);
			expect(tokens.access_token.split('.')).toHaveLength(3);
		});

		it('a token of the previous key verifies while that key is published, then not', async () => {
			const env = await jwtSetup({ lifetimes: { accessToken: '3h' } });
			const { tokens } = await issueJwt(env);
			const before = decodeProtectedHeader(tokens.access_token).kid;
			const next = await generateSigningKey({
				alg: 'ES256',
				status: 'next',
				now: env.clock.now(),
				activateAt: env.clock.now(),
			});
			await env.keys.insertKey(next);
			const at = env.clock.now();
			expect(
				await env.keys.promote(next.kid, at, new Date(at.getTime() + 3600_000)),
			).toBe(true);

			expect(
				await env.oauth.authenticate(bearer(tokens.access_token), { resource }),
			).not.toBeNull();
			const fresh = (await issueJwt(env)).tokens.access_token;
			expect(decodeProtectedHeader(fresh).kid).toBe(next.kid);
			expect(next.kid).not.toBe(before);

			env.clock.advance(90 * 60_000);
			expect(
				await env.oauth.authenticate(bearer(tokens.access_token), { resource }),
			).toBeNull();
			expect(
				await env.oauth.authenticate(bearer(fresh), { resource }),
			).not.toBeNull();
		});
	});

	it('issues no JWT without the option: the default stays opaque', async () => {
		const env = setup();
		await env.ready;
		expect(env.oauth.jwks).toBeUndefined();
		const { requestId } = await env.oauth.authorize(query());
		const user = await env.auth.create(ada);
		const { redirectTo } = await env.oauth.approve(user, requestId);
		const tokens = await env.oauth.exchangeCode(
			tokenRequest(codeOf(redirectTo)),
		);
		expect(tokens.access_token.split('.')).toHaveLength(1);
	});

	it('refuses to issue when the store has no current key, naming the fix', async () => {
		const env = await jwtSetup({
			accessTokens: { format: 'jwt', keys: createMemorySigningKeys() },
		});
		expect(await refused(issueJwt(env))).toMatchObject({
			message:
				'createOAuthServer: no current signing key: run rotateSigningKeys before issuing JWT access tokens',
		});
	});

	it('does not burn the code when no key exists: it can be exchanged once a key does', async () => {
		const keys = createMemorySigningKeys();
		const env = setup({ accessTokens: { format: 'jwt', keys } });
		await env.ready;
		const user = await env.auth.create(ada);
		const { requestId } = await env.oauth.authorize(query());
		const { redirectTo } = await env.oauth.approve(user, requestId);
		const params = tokenRequest(codeOf(redirectTo));
		expect(await refused(env.oauth.exchangeCode(params))).toMatchObject({
			message: expect.stringContaining('no current signing key'),
		});
		await rotateSigningKeys(keys, {
			now: env.clock.now(),
			lead: '1h',
			retireAfter: '2h',
		});
		const tokens = await env.oauth.exchangeCode(params);
		expect(tokens.access_token.split('.')).toHaveLength(3);
	});
});
