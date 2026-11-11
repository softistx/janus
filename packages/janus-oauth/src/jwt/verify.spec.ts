import { describe, expect, it } from 'bun:test';
import { decodeJwt, importJWK, SignJWT } from 'jose';
import { bearer, clientId, issuer, refused, resource } from '../../test/flow';
import { generateSigningKey } from '../keys/generate';
import type { SigningKeyRecord } from '../keys/types';
import { hashOAuthSecret } from '../secrets';
import { createOAuthServer } from '../server/create';
import { issueJwt, jwtSetup } from './jwt.fixtures';

type Env = Awaited<ReturnType<typeof jwtSetup>>;
const HOUR = 3600_000;

async function currentKey(env: Env): Promise<SigningKeyRecord> {
	const key = (await env.keys.findKeys(env.clock.now())).find(
		(k) => k.status === 'current',
	);
	if (key === undefined) throw new Error('no current key');
	return key;
}

interface Forge {
	readonly key?: SigningKeyRecord;
	readonly header?: Record<string, unknown>;
	readonly iss?: string;
	readonly secret?: Uint8Array;
	readonly lifetime?: number;
}

/** A token with the right claims, signed as `forge` says, and a live record for its hash: only the JWT checks can refuse it. */
async function forged(env: Env, grantId: string, forge: Forge = {}) {
	const key = forge.key ?? (await currentKey(env));
	const now = env.clock.now();
	const expiresAt = new Date(now.getTime() + (forge.lifetime ?? HOUR));
	const alg =
		typeof forge.header?.['alg'] === 'string' ? forge.header['alg'] : key.alg;
	const header = { alg, typ: 'at+jwt', kid: key.kid, ...forge.header };
	for (const [name, value] of Object.entries(header)) {
		if (value === undefined) delete (header as Record<string, unknown>)[name];
	}
	const jwt = new SignJWT({ client_id: clientId, scope: 'read' })
		.setProtectedHeader(header as { alg: string })
		.setIssuer(forge.iss ?? issuer)
		.setSubject(env.user.id)
		.setAudience(resource)
		.setJti('forged')
		.setIssuedAt(now)
		.setExpirationTime(expiresAt);
	const token =
		alg === 'none'
			? `${Buffer.from(JSON.stringify(header)).toString('base64url')}.${Buffer.from(JSON.stringify({ iss: issuer, sub: env.user.id, aud: resource, client_id: clientId, scope: 'read', jti: 'forged', iat: Math.floor(now.getTime() / 1000), exp: Math.floor(expiresAt.getTime() / 1000) })).toString('base64url')}.`
			: await jwt.sign(
					forge.secret ?? (await importJWK({ ...key.privateJwk }, key.alg)),
				);
	await env.store.insertAccessToken({
		tokenHash: hashOAuthSecret(token),
		grantId,
		userId: env.user.id,
		clientId,
		resource,
		scopes: ['read'],
		createdAt: now,
		expiresAt,
		revokedAt: null,
	});
	return token;
}

const check = (env: Env, token: string) =>
	env.oauth.authenticate(bearer(token), { resource });

describe('verifying a JWT access token that has a live record', () => {
	it('control: a well-formed forgery by the current key is accepted, so the cases below test the JWT checks', async () => {
		const env = await jwtSetup();
		const { grantId } = await issueJwt(env);
		expect(await check(env, await forged(env, grantId))).not.toBeNull();
	});

	const cases: [string, (env: Env) => Promise<Forge>][] = [
		['a typ other than at+jwt', async () => ({ header: { typ: 'JWT' } })],
		['another issuer', async () => ({ iss: 'https://evil.example.test' })],
		['no kid', async () => ({ header: { kid: undefined } })],
		['alg none', async () => ({ header: { alg: 'none' } })],
		[
			'HS256 keyed with the public JWK',
			async (env) => ({
				header: { alg: 'HS256' },
				secret: new TextEncoder().encode(
					JSON.stringify((await currentKey(env)).publicJwk),
				),
			}),
		],
		[
			'a next key, which does not sign yet',
			async (env) => {
				const next = await generateSigningKey({
					alg: 'ES256',
					status: 'next',
					now: env.clock.now(),
					activateAt: new Date(env.clock.now().getTime() + HOUR),
				});
				await env.keys.insertKey(next);
				return { key: next };
			},
		],
	];
	for (const [name, setUp] of cases) {
		it(`refuses ${name}`, async () => {
			const env = await jwtSetup();
			const { grantId } = await issueJwt(env);
			const token = await forged(env, grantId, await setUp(env));
			expect(await check(env, token)).toBeNull();
		});
	}

	it('throws on a key record with an unsupported alg: a fault, not a refusal', async () => {
		const env = await jwtSetup();
		const { grantId } = await issueJwt(env);
		const key = await currentKey(env);
		const token = await forged(env, grantId);
		env.keys.findPublicKeys = async () => [{ ...key, alg: 'HS256' } as never];
		await expect(check(env, token)).rejects.toBeInstanceOf(TypeError);
	});

	it('refuses a retired key once past its publishUntil, not before', async () => {
		const env = await jwtSetup({ lifetimes: { accessToken: '10h' } });
		const { grantId } = await issueJwt(env);
		const old = await currentKey(env);
		const token = await forged(env, grantId, { key: old, lifetime: 10 * HOUR });
		const next = await generateSigningKey({
			alg: 'ES256',
			status: 'next',
			now: env.clock.now(),
			activateAt: env.clock.now(),
		});
		await env.keys.insertKey(next);
		const at = env.clock.now();
		await env.keys.promote(next.kid, at, new Date(at.getTime() + HOUR));
		expect(await check(env, token)).not.toBeNull();
		env.clock.advance(2 * HOUR);
		expect(await check(env, token)).toBeNull();
	});

	it('throws, never refuses quietly, on a corrupt public key record', async () => {
		const env = await jwtSetup();
		const { tokens } = await issueJwt(env);
		const broken = {
			...env.keys,
			findPublicKeys: async (now: Date) =>
				(await env.keys.findPublicKeys(now)).map((k) => ({
					...k,
					publicJwk: { ...k.publicJwk, x: '!!not-base64url!!' },
				})),
		};
		const oauth = createOAuthServer({
			auth: env.auth,
			store: env.store,
			issuer,
			resources: { [resource]: { scopes: ['read', 'write'] } },
			clock: env.clock,
			accessTokens: { format: 'jwt', keys: broken },
		});
		const error = await refused(
			oauth.authenticate(bearer(tokens.access_token), { resource }),
		);
		expect(error).toBeInstanceOf(Error);
		expect(decodeJwt(tokens.access_token).iss).toBe(issuer);
	});
});
