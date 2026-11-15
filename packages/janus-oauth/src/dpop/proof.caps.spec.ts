import { describe, expect, it } from 'bun:test';
import { exportJWK, generateKeyPair, SignJWT } from 'jose';
import type { OAuthError } from '../server/errors';
import { verifyDPoPProof } from './proof';

const now = new Date('2026-11-15T12:00:00Z');
const url = 'https://api.example.com/token';
const check = {
	method: 'POST',
	url,
	now,
	algorithms: ['ES256'],
	proofLifetime: 60_000,
} as const;

async function proofWith(jti: string): Promise<string> {
	const pair = await generateKeyPair('ES256', { extractable: true });
	return new SignJWT({
		htm: 'POST',
		htu: url,
		jti,
		iat: now.getTime() / 1000,
	})
		.setProtectedHeader({
			alg: 'ES256',
			typ: 'dpop+jwt',
			jwk: await exportJWK(pair.publicKey),
		})
		.sign(pair.privateKey);
}

async function description(proof: string): Promise<string> {
	try {
		await verifyDPoPProof(proof, check);
	} catch (error) {
		expect((error as OAuthError).code).toBe('invalid_dpop_proof');
		return (error as OAuthError).message;
	}
	throw new Error('expected a refusal');
}

describe('DPoP proof size caps', () => {
	it('refuses a proof over 4096 characters before decoding it', async () => {
		expect(await description('x'.repeat(4097))).toContain('too long');
	});

	it('refuses a jti over 256 characters', async () => {
		expect(await description(await proofWith('j'.repeat(257)))).toContain(
			'jti is too long',
		);
	});

	it('accepts a jti of exactly 256 characters', async () => {
		const proof = await proofWith('j'.repeat(256));
		expect(proof.length).toBeLessThanOrEqual(4096);
		expect((await verifyDPoPProof(proof, check)).jti).toHaveLength(256);
	});
});
