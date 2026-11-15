import { describe, expect, it } from 'bun:test';
import { exportJWK, generateKeyPair, type JWK, SignJWT } from 'jose';
import { OAuthError } from '../server/errors';
import { type DPoPProofCheck, verifyDPoPProof } from './proof';

const now = new Date('2026-11-15T12:00:00Z');
const nowS = now.getTime() / 1000;
const url = 'https://api.example.com/token';
const check = (over: Partial<DPoPProofCheck> = {}): DPoPProofCheck => ({
	method: 'POST',
	url,
	now,
	algorithms: ['ES256', 'EdDSA'],
	proofLifetime: 60_000,
	...over,
});
const claims = (over: Record<string, unknown> = {}) => ({
	htm: 'POST',
	htu: url,
	jti: 'j',
	iat: nowS,
	...over,
});

async function ec() {
	const pair = await generateKeyPair('ES256', { extractable: true });
	return { ...pair, jwk: await exportJWK(pair.publicKey) };
}

async function sign(
	payload: Record<string, unknown>,
	header: Record<string, unknown>,
) {
	const k = await ec();
	const full: Record<string, unknown> = {
		alg: 'ES256',
		typ: 'dpop+jwt',
		jwk: k.jwk,
		...header,
	};
	for (const key of Object.keys(full))
		if (full[key] === undefined) delete full[key];
	return new SignJWT(payload as never)
		.setProtectedHeader(full as { alg: string })
		.sign(k.privateKey);
}

async function refused(jwt: string, over: Partial<DPoPProofCheck> = {}) {
	try {
		await verifyDPoPProof(jwt, check(over));
	} catch (error) {
		expect(error).toBeInstanceOf(OAuthError);
		expect((error as OAuthError).code).toBe('invalid_dpop_proof');
		return;
	}
	throw new Error('expected a refusal');
}

const b64 = (value: unknown) =>
	Buffer.from(JSON.stringify(value)).toString('base64url');

describe('verifyDPoPProof header rejections', () => {
	it('refuses alg none', async () => {
		const jwk = (await ec()).jwk;
		await refused(
			`${b64({ alg: 'none', typ: 'dpop+jwt', jwk })}.${b64(claims())}.`,
			{ algorithms: ['ES256', 'EdDSA'] },
		);
	});

	it('refuses HS256 with an oct jwk', async () => {
		const jwk: JWK = {
			kty: 'oct',
			k: 'c2VjcmV0LXNlY3JldC1zZWNyZXQtc2VjcmV0LTEyMzQ',
		};
		const jwt = await new SignJWT(claims() as never)
			.setProtectedHeader({ alg: 'HS256', typ: 'dpop+jwt', jwk })
			.sign(Buffer.from(jwk.k as string, 'base64url'));
		await refused(jwt);
		await refused(jwt, { algorithms: ['ES256', 'EdDSA'] });
	});

	it('refuses an ES256 proof whose jwk is RSA or OKP', async () => {
		const rsa = await generateKeyPair('RS256', { extractable: true });
		const okp = await generateKeyPair('EdDSA', { extractable: true });
		for (const jwk of [
			await exportJWK(rsa.publicKey),
			await exportJWK(okp.publicKey),
		]) {
			await refused(await sign(claims(), { jwk }));
		}
	});

	it('refuses a missing typ', async () => {
		await refused(await sign(claims(), { typ: undefined }));
	});

	it('refuses a jwk that is an array or a string', async () => {
		await refused(await sign(claims(), { jwk: [] }));
		await refused(await sign(claims(), { jwk: 'key' }));
	});
});

describe('verifyDPoPProof claim rejections and tolerances', () => {
	it('refuses a non-string jti', async () => {
		await refused(await sign(claims({ jti: 42 }), {}));
	});

	it('refuses a non-numeric iat', async () => {
		await refused(await sign(claims({ iat: 'now' }), {}));
	});

	it('accepts a mixed-case scheme and host in htu', async () => {
		const jwt = await sign(
			claims({ htu: 'HTTPS://API.Example.com/token' }),
			{},
		);
		await verifyDPoPProof(jwt, check());
	});

	it('accepts an explicit default port in htu', async () => {
		const jwt = await sign(
			claims({ htu: 'https://api.example.com:443/token' }),
			{},
		);
		await verifyDPoPProof(jwt, check());
	});

	it('ignores a nonce claim when no nonce is expected', async () => {
		const jwt = await sign(claims({ nonce: 'whatever' }), {});
		await verifyDPoPProof(jwt, check());
	});
});
