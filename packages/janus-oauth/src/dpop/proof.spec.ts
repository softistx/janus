import { describe, expect, it } from 'bun:test';
import { createHash } from 'node:crypto';
import {
	exportJWK,
	generateKeyPair,
	type JWK,
	type JWTPayload,
	SignJWT,
} from 'jose';
import { OAuthError } from '../server/errors';
import { type DPoPProofCheck, verifyDPoPProof } from './proof';
import { jwkThumbprint } from './thumbprint';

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

async function keys(alg = 'ES256') {
	const pair = await generateKeyPair(alg, { extractable: true });
	return { ...pair, jwk: await exportJWK(pair.publicKey) };
}

interface Make {
	alg?: string;
	typ?: string;
	jwk?: JWK | null;
	claims?: JWTPayload;
	drop?: string;
}

async function proof(make: Make = {}) {
	const alg = make.alg ?? 'ES256';
	const k = await keys(alg);
	const claims: JWTPayload = {
		htm: 'POST',
		htu: url,
		jti: 'jti-1',
		iat: nowS,
		...make.claims,
	};
	if (make.drop) delete claims[make.drop];
	const header: Record<string, unknown> = { alg, typ: make.typ ?? 'dpop+jwt' };
	if (make.jwk !== null) header['jwk'] = make.jwk ?? k.jwk;
	const jwt = await new SignJWT(claims)
		.setProtectedHeader(header as { alg: string })
		.sign(k.privateKey);
	return { jwt, jwk: k.jwk };
}

async function refusal(
	promise: Promise<unknown>,
): Promise<{ code: string; description: string }> {
	try {
		await promise;
	} catch (error) {
		if (error instanceof OAuthError) {
			return { code: error.code, description: error.message };
		}
		throw error;
	}
	throw new Error('expected a refusal');
}

const invalid = async (make: Make, over: Partial<DPoPProofCheck> = {}) => {
	const { jwt } = await proof(make);
	const r = await refusal(verifyDPoPProof(jwt, check(over)));
	expect(r.code).toBe('invalid_dpop_proof');
	return r.description;
};

describe('verifyDPoPProof', () => {
	it('accepts a proof and returns the key thumbprint', async () => {
		const { jwt, jwk } = await proof();
		const result = await verifyDPoPProof(jwt, check());
		expect(result).toEqual({
			jkt: await jwkThumbprint(jwk),
			jti: 'jti-1',
			iat: nowS,
		});
	});

	it('accepts an EdDSA proof', async () => {
		const { jwt } = await proof({ alg: 'EdDSA' });
		expect((await verifyDPoPProof(jwt, check())).jti).toBe('jti-1');
	});

	it('ignores the query and fragment of htu and of the request URL', async () => {
		const { jwt } = await proof({ claims: { htu: `${url}?a=1#frag` } });
		await verifyDPoPProof(jwt, check({ url: `${url}?b=2` }));
	});

	it('refuses a token that is not a JWT', async () => {
		const r = await refusal(verifyDPoPProof('nope', check()));
		expect(r.code).toBe('invalid_dpop_proof');
	});

	it('refuses another typ', async () => {
		expect(await invalid({ typ: 'JWT' })).toMatch(/typ/);
	});

	it('refuses an algorithm outside the list', async () => {
		expect(await invalid({ alg: 'ES384' })).toMatch(/algorithm/);
	});

	it('refuses a missing jwk', async () => {
		expect(await invalid({ jwk: null })).toMatch(/jwk/);
	});

	it('refuses a jwk with a private member', async () => {
		const pair = await generateKeyPair('ES256', { extractable: true });
		const jwk = await exportJWK(pair.privateKey);
		const jwt = await new SignJWT({
			htm: 'POST',
			htu: url,
			jti: 'x',
			iat: nowS,
		})
			.setProtectedHeader({ alg: 'ES256', typ: 'dpop+jwt', jwk })
			.sign(pair.privateKey);
		const r = await refusal(verifyDPoPProof(jwt, check()));
		expect(r.description).toMatch(/private/);
	});

	it('refuses a signature that is not the jwk key', async () => {
		const other = await keys();
		expect(await invalid({ jwk: other.jwk })).toMatch(/signature/);
	});

	it('refuses another method', async () => {
		expect(await invalid({}, { method: 'GET' })).toMatch(/htm/);
	});

	it('refuses another URL', async () => {
		expect(await invalid({}, { url: 'https://api.example.com/other' })).toMatch(
			/htu/,
		);
	});

	it('refuses a missing jti', async () => {
		expect(await invalid({ drop: 'jti' })).toMatch(/jti/);
		expect(await invalid({ claims: { jti: '' } })).toMatch(/jti/);
	});

	it('refuses a missing iat', async () => {
		expect(await invalid({ drop: 'iat' })).toMatch(/iat/);
	});

	it('refuses a proof older than the lifetime plus skew, accepts the edge', async () => {
		await verifyDPoPProof(
			(await proof({ claims: { iat: nowS - 65 } })).jwt,
			check(),
		);
		expect(await invalid({ claims: { iat: nowS - 66 } })).toMatch(/old/);
	});

	it('refuses a proof from the future beyond the skew', async () => {
		await verifyDPoPProof(
			(await proof({ claims: { iat: nowS + 5 } })).jwt,
			check(),
		);
		expect(await invalid({ claims: { iat: nowS + 6 } })).toMatch(/future/);
	});

	describe('with an access token', () => {
		const accessToken = 'at-123';
		const ath = createHash('sha256').update(accessToken).digest('base64url');

		it('accepts the matching ath', async () => {
			const { jwt } = await proof({ claims: { ath } });
			await verifyDPoPProof(jwt, check({ accessToken }));
		});

		it('refuses a wrong or missing ath', async () => {
			expect(await invalid({ claims: { ath: 'x' } }, { accessToken })).toMatch(
				/ath/,
			);
			expect(await invalid({}, { accessToken })).toMatch(/ath/);
		});

		it('refuses an ath when no token is given', async () => {
			expect(await invalid({ claims: { ath } })).toMatch(/ath/);
		});
	});

	describe('with a nonce', () => {
		it('accepts the expected nonce', async () => {
			const { jwt } = await proof({ claims: { nonce: 'n1' } });
			await verifyDPoPProof(jwt, check({ nonce: 'n1' }));
		});

		it('answers use_dpop_nonce for a missing or stale nonce', async () => {
			for (const claims of [{}, { nonce: 'old' }]) {
				const { jwt } = await proof({ claims });
				const r = await refusal(verifyDPoPProof(jwt, check({ nonce: 'n1' })));
				expect(r.code).toBe('use_dpop_nonce');
			}
		});
	});
});
