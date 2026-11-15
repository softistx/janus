/** The signing algorithms a DPoP proof may use (RFC 9449 §3.1, RFC 7518). */
export type DPoPAlgorithm = 'ES256' | 'ES384' | 'EdDSA' | 'PS256';

/** Every algorithm this package can verify, in preference order. */
export const DPOP_ALGORITHMS: readonly DPoPAlgorithm[] = [
	'ES256',
	'ES384',
	'EdDSA',
	'PS256',
];

/** The algorithms accepted when `dpop.algorithms` is not set. */
export const DEFAULT_DPOP_ALGORITHMS: readonly DPoPAlgorithm[] = [
	'ES256',
	'EdDSA',
];

/** What a verified proof proves: the key, the proof's id and its time. */
export interface DPoPProof {
	/** The RFC 7638 thumbprint of the proof's public key (the `jkt`). */
	readonly jkt: string;
	/** The proof's `jti`, to spend in a replay cache. */
	readonly jti: string;
	/** The proof's `iat`, in seconds since the epoch. */
	readonly iat: number;
}
