import { calculateJwkThumbprint, type JWK } from 'jose';

/** The RFC 7638 SHA-256 thumbprint of a public JWK, base64url: the `jkt` of RFC 9449. */
export function jwkThumbprint(jwk: JWK): Promise<string> {
	return calculateJwkThumbprint(jwk, 'sha256');
}
