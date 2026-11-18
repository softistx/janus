/**
 * The ID token's `at_hash` (OpenID Connect Core §3.1.3.6): the left half of
 * the hash of the access token's ASCII octets, base64url encoded. oauth4webapi
 * does not read it (no `at_hash` in its 3.8.8 source), so it is checked here.
 */

import { timingSafeEqual } from 'node:crypto';

type Hash = 'SHA-256' | 'SHA-384' | 'SHA-512';

/**
 * The hash a signature algorithm names: the size in its name for `RS`, `PS`
 * and `ES`; SHA-512 for `EdDSA`, which is what the OpenID Foundation's EdDSA
 * profile says for Ed25519. Ed448 (SHAKE256) is not supported: oauth4webapi's
 * key selection only takes an `Ed25519` key for `EdDSA`, so an Ed448 token
 * never verifies. `undefined` for any other algorithm.
 */
export function atHashAlgorithm(alg: string): Hash | undefined {
	if (alg === 'EdDSA') return 'SHA-512';
	const size = /^(?:RS|PS|ES)(256|384|512)$/.exec(alg)?.[1];
	return size === undefined ? undefined : (`SHA-${size}` as Hash);
}

/** The `at_hash` of an access token for the algorithm the ID token was signed with. */
export async function atHashOf(
	alg: string,
	accessToken: string,
): Promise<string | undefined> {
	const hash = atHashAlgorithm(alg);
	// The access token is ASCII (RFC 6749 §A.12); anything else cannot have been hashed that way.
	if (hash === undefined || !/^[\x20-\x7e]+$/.test(accessToken)) return;
	const digest = await crypto.subtle.digest(
		hash,
		new TextEncoder().encode(accessToken),
	);
	return Buffer.from(digest.slice(0, digest.byteLength / 2)).toString(
		'base64url',
	);
}

/**
 * Whether `claim` (the ID token's `at_hash`) is the hash of `accessToken`,
 * compared in constant time. A claim that is not a string, or an algorithm
 * with no hash, does not match.
 */
export async function atHashMatches(
	alg: string,
	claim: unknown,
	accessToken: string,
): Promise<boolean> {
	if (typeof claim !== 'string') return false;
	const expected = await atHashOf(alg, accessToken);
	if (expected === undefined) return false;
	const given = Buffer.from(claim);
	const wanted = Buffer.from(expected);
	return given.length === wanted.length && timingSafeEqual(given, wanted);
}
