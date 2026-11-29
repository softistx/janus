import { describe, expect, test } from 'bun:test';
import type { OAuthServer } from '@softistx/janus-oauth';
import { importJWK, SignJWT } from 'jose';
import { clientId, issuer, setup } from '../../test/flow';
import { readHint } from './hint';

async function env() {
	const e = await setup();
	const key = await e.keys.findCurrentKey(new Date());
	if (key === null) throw new Error('no key');
	const secret = await importJWK({ ...key.privateJwk }, key.alg);
	const sign = (
		header: Record<string, unknown> = {},
		claims: { iss?: string; sub?: string } = {},
	) =>
		new SignJWT({})
			.setProtectedHeader({ alg: key.alg, kid: key.kid, typ: 'JWT', ...header })
			.setIssuer(claims.iss ?? issuer)
			.setSubject(claims.sub ?? 'user-1')
			.setAudience(clientId)
			.setIssuedAt()
			.setExpirationTime('1m')
			.sign(secret);
	return { ...e, sign };
}

const b64 = (value: unknown) =>
	Buffer.from(JSON.stringify(value)).toString('base64url');

describe('readHint', () => {
	test('reads a token this issuer signed', async () => {
		const e = await env();
		expect(await readHint(e.oauth, await e.sign())).toEqual({
			subject: 'user-1',
			audiences: [clientId],
		});
	});

	test('an access token (typ at+jwt) is no hint', async () => {
		const e = await env();
		expect(await readHint(e.oauth, await e.sign({ typ: 'at+jwt' }))).toBeNull();
	});

	test('a token with no typ is a hint', async () => {
		const e = await env();
		const token = await e.sign({ typ: undefined });
		expect(await readHint(e.oauth, token)).not.toBeNull();
	});

	test('alg none is refused', async () => {
		const e = await env();
		const token = `${b64({ alg: 'none' })}.${b64({
			iss: issuer,
			sub: 'user-1',
			aud: clientId,
		})}.`;
		expect(await readHint(e.oauth, token)).toBeNull();
	});

	test('an HS256 token, whatever its secret, is refused', async () => {
		const e = await env();
		const token = await new SignJWT({})
			.setProtectedHeader({ alg: 'HS256' })
			.setIssuer(issuer)
			.setSubject('user-1')
			.setAudience(clientId)
			.sign(new TextEncoder().encode('x'.repeat(32)));
		expect(await readHint(e.oauth, token)).toBeNull();
	});

	test('another issuer in iss is refused', async () => {
		const e = await env();
		const token = await e.sign({}, { iss: 'https://other.example.test' });
		expect(await readHint(e.oauth, token)).toBeNull();
	});

	test('an empty subject is refused', async () => {
		const e = await env();
		expect(await readHint(e.oauth, await e.sign({}, { sub: '' }))).toBeNull();
	});

	test('an empty JWKS verifies nothing', async () => {
		const e = await env();
		const empty = { ...e.oauth, jwks: async () => ({ keys: [] }) };
		expect(await readHint(empty as OAuthServer, await e.sign())).toBeNull();
	});

	test('a server without keys reads nothing', async () => {
		const e = await env();
		const none = { ...e.oauth, jwks: undefined };
		expect(await readHint(none as OAuthServer, await e.sign())).toBeNull();
	});

	test('a key published without alg falls back to its curve', async () => {
		const e = await env();
		const published = (await e.oauth.jwks?.()) ?? { keys: [] };
		const bare = {
			...e.oauth,
			jwks: async () => ({
				keys: published.keys.map(({ alg: _alg, ...rest }) => rest),
			}),
		};
		expect(
			await readHint(bare as unknown as OAuthServer, await e.sign()),
		).toEqual({
			subject: 'user-1',
			audiences: [clientId],
		});
	});

	test('an Ed25519 key published without alg is read as EdDSA', async () => {
		const e = await setup({}, 'EdDSA');
		const key = await e.keys.findCurrentKey(new Date());
		if (key === null) throw new Error('no key');
		const secret = await importJWK({ ...key.privateJwk }, key.alg);
		const hint = await new SignJWT({})
			.setProtectedHeader({ alg: 'EdDSA', kid: key.kid, typ: 'JWT' })
			.setIssuer(issuer)
			.setSubject('user-1')
			.setAudience(clientId)
			.setIssuedAt()
			.setExpirationTime('1m')
			.sign(secret);
		const published = (await e.oauth.jwks?.()) ?? { keys: [] };
		const bare = {
			...e.oauth,
			jwks: async () => ({
				keys: published.keys.map(({ alg: _alg, ...rest }) => rest),
			}),
		};
		expect(await readHint(bare as unknown as OAuthServer, hint)).toEqual({
			subject: 'user-1',
			audiences: [clientId],
		});
	});

	test('a key of an unknown type published without alg is skipped', async () => {
		const e = await env();
		const published = (await e.oauth.jwks?.()) ?? { keys: [] };
		const odd = {
			...e.oauth,
			jwks: async () => ({
				keys: published.keys.map(({ alg: _alg, ...rest }) => ({
					...rest,
					kty: 'RSA',
				})),
			}),
		};
		expect(
			await readHint(odd as unknown as OAuthServer, await e.sign()),
		).toBeNull();
	});
});
