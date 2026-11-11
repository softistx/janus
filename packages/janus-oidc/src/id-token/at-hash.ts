/** `at_hash` (OpenID Connect Core §3.1.3.6): the left half of the access token's hash, base64url. */

import type { SigningAlg } from '@softistx/janus-oauth';
import { base64url } from 'jose';

/** The hash the signing algorithm names: SHA-256 for ES256, SHA-512 for Ed25519 (EdDSA). */
const hashOf = (alg: SigningAlg): 'SHA-256' | 'SHA-512' =>
	alg === 'EdDSA' ? 'SHA-512' : 'SHA-256';

export async function atHash(
	alg: SigningAlg,
	accessToken: string,
): Promise<string> {
	const digest = await crypto.subtle.digest(
		hashOf(alg),
		new TextEncoder().encode(accessToken),
	);
	return base64url.encode(
		new Uint8Array(digest).slice(0, digest.byteLength / 2),
	);
}
