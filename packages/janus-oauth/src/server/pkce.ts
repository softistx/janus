import { createHash, timingSafeEqual } from 'node:crypto';

/** RFC 7636 §4.1: 43 to 128 characters of `A-Z a-z 0-9 - . _ ~`. */
const VERIFIER = /^[A-Za-z0-9\-._~]{43,128}$/;
/** An S256 challenge is a base64url SHA-256: 43 characters. */
const CHALLENGE = /^[A-Za-z0-9\-_]{43}$/;

export function isCodeChallenge(value: string): boolean {
	return CHALLENGE.test(value);
}

/** Whether `verifier` hashes (S256) to `challenge`, in constant time. */
export function verifyPkce(verifier: string, challenge: string): boolean {
	if (!VERIFIER.test(verifier)) return false;
	const computed = createHash('sha256').update(verifier).digest();
	const expected = Buffer.from(challenge, 'base64url');
	return (
		expected.length === computed.length && timingSafeEqual(computed, expected)
	);
}

/** The S256 challenge of a verifier: what a client sends, and what specs compute. */
export function s256Challenge(verifier: string): string {
	return createHash('sha256').update(verifier).digest('base64url');
}
