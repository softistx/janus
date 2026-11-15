import { createHash } from 'node:crypto';
import { decodeProtectedHeader, importJWK, type JWK, jwtVerify } from 'jose';
import { OAuthError } from '../server/errors';
import { jwkThumbprint } from './thumbprint';
import type { DPoPAlgorithm, DPoPProof } from './types';

/** Seconds of clock skew tolerated on `iat`, either way. */
export const SKEW_SECONDS = 5;
const PRIVATE_MEMBERS = ['d', 'p', 'q', 'dp', 'dq', 'qi', 'k', 'oth'] as const;

/** What a proof is checked against. */
export interface DPoPProofCheck {
	/** The request's HTTP method (`htm`). */
	readonly method: string;
	/** The request's URL (`htu`); query and fragment are ignored. */
	readonly url: string;
	/** The access token the proof must hash into `ath`; absent at the token endpoint. */
	readonly accessToken?: string;
	/** The server nonce the proof must carry; absent when nonces are off. */
	readonly nonce?: string;
	readonly now: Date;
	readonly algorithms: readonly DPoPAlgorithm[];
	/** How old a proof may be, in milliseconds. */
	readonly proofLifetime: number;
}

/** The longest proof read, in characters: refused before it is decoded. */
const MAX_PROOF_LENGTH = 4096;
/** The longest `jti` accepted, in characters. */
const MAX_JTI_LENGTH = 256;

const invalid = (description: string): OAuthError =>
	new OAuthError('invalid_dpop_proof', description);

/** The URL without its query and fragment (RFC 9449 §4.2 `htu`). */
function withoutQuery(url: string): string {
	try {
		const parsed = new URL(url);
		parsed.search = '';
		parsed.hash = '';
		return parsed.href;
	} catch {
		return url.split('#')[0]?.split('?')[0] ?? url;
	}
}

function publicKey(header: { jwk?: unknown }): JWK {
	const jwk = header.jwk;
	if (typeof jwk !== 'object' || jwk === null || Array.isArray(jwk)) {
		throw invalid('the proof header has no jwk');
	}
	for (const member of PRIVATE_MEMBERS) {
		if (member in jwk) throw invalid('the proof jwk holds a private key');
	}
	return jwk as JWK;
}

interface DPoPClaims {
	readonly htm?: unknown;
	readonly htu?: unknown;
	readonly jti?: unknown;
	readonly iat?: unknown;
	readonly ath?: unknown;
	readonly nonce?: unknown;
}

function checkClaims(payload: DPoPClaims, check: DPoPProofCheck): void {
	if (payload.htm !== check.method) throw invalid('htm does not match');
	if (
		typeof payload.htu !== 'string' ||
		withoutQuery(payload.htu) !== withoutQuery(check.url)
	) {
		throw invalid('htu does not match');
	}
	if (typeof payload.jti !== 'string' || payload.jti === '') {
		throw invalid('the proof has no jti');
	}
	if (payload.jti.length > MAX_JTI_LENGTH) {
		throw invalid('the proof jti is too long');
	}
	const iat = payload.iat;
	if (typeof iat !== 'number') throw invalid('the proof has no iat');
	const nowSeconds = check.now.getTime() / 1000;
	const lifetime = check.proofLifetime / 1000;
	if (iat < nowSeconds - lifetime - SKEW_SECONDS) {
		throw invalid('the proof is too old');
	}
	if (iat > nowSeconds + SKEW_SECONDS) {
		throw invalid('the proof is from the future');
	}
	if (check.accessToken !== undefined) {
		const ath = createHash('sha256')
			.update(check.accessToken)
			.digest('base64url');
		if (payload.ath !== ath)
			throw invalid('ath does not match the access token');
	} else if (payload.ath !== undefined) {
		throw invalid('ath is only for a request with an access token');
	}
	if (check.nonce !== undefined && payload.nonce !== check.nonce) {
		throw new OAuthError('use_dpop_nonce', 'the proof needs the current nonce');
	}
}

/**
 * Verifies a DPoP proof JWT (RFC 9449 §4.3) and returns its key thumbprint.
 * Throws `invalid_dpop_proof`, or `use_dpop_nonce` when only the nonce is
 * missing or stale. Replay (`jti`) is the caller's to spend.
 */
export async function verifyDPoPProof(
	proof: string,
	check: DPoPProofCheck,
): Promise<DPoPProof> {
	if (proof.length > MAX_PROOF_LENGTH) throw invalid('the proof is too long');
	let header: ReturnType<typeof decodeProtectedHeader>;
	try {
		header = decodeProtectedHeader(proof);
	} catch {
		throw invalid('the proof is not a JWT');
	}
	if (header.typ !== 'dpop+jwt') throw invalid('typ must be dpop+jwt');
	const alg = header.alg as DPoPAlgorithm;
	if (!check.algorithms.includes(alg)) {
		throw invalid('the proof algorithm is not allowed');
	}
	const jwk = publicKey(header);
	let payload: DPoPClaims;
	try {
		const key = await importJWK(jwk, alg);
		payload = (
			await jwtVerify(proof, key, {
				algorithms: [...check.algorithms],
				currentDate: check.now,
			})
		).payload;
	} catch {
		throw invalid('the proof is not valid or its signature does not verify');
	}
	checkClaims(payload, check);
	return {
		jkt: await jwkThumbprint(jwk),
		jti: payload.jti as string,
		iat: payload.iat as number,
	};
}
