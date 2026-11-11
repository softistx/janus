/** The algorithms a signing key may use: ES256 by default, EdDSA (Ed25519) opt-in. */
export type SigningAlg = 'ES256' | 'EdDSA';

/** Where a key is in its life: `next` is published ahead, `current` signs, `retired` is only still published. */
export type SigningKeyStatus = 'current' | 'next' | 'retired';

/**
 * The public half of a key, as published in a JWKS. `d` is typed `never`, so a
 * private JWK does not fit where a public one is expected.
 */
export interface PublicJwk {
	readonly kty: 'EC' | 'OKP';
	readonly crv: 'P-256' | 'Ed25519';
	readonly x: string;
	readonly y?: string;
	readonly kid: string;
	readonly alg: SigningAlg;
	readonly use: 'sig';
	readonly d?: never;
}

/** The private JWK: the public members plus `d`. A store holds it; an adapter encrypts it at rest. */
export type PrivateJwk = Omit<PublicJwk, 'd'> & { readonly d: string };

/** One signing key as a store holds it. */
export interface SigningKeyRecord {
	/** The RFC 7638 thumbprint of the public JWK. */
	readonly kid: string;
	readonly alg: SigningAlg;
	readonly status: SigningKeyStatus;
	readonly publicJwk: PublicJwk;
	readonly privateJwk: PrivateJwk;
	readonly createdAt: Date;
	/** When a `next` key is due to become current. `promote` leaves it as is, and `activatedAt` records when the key did become current. */
	readonly activateAt: Date;
	/** When the key became current, or `null` while it is `next`. */
	readonly activatedAt: Date | null;
	/** When the key was retired, or `null`. */
	readonly retiredAt: Date | null;
	/** Until when a retired key stays in the JWKS, or `null` while it is not retired. */
	readonly publishUntil: Date | null;
}

/** A signing key without its private JWK: what `findPublicKeys` answers. */
export type PublicSigningKey = Omit<SigningKeyRecord, 'privateJwk'>;

/** A key as a caller inserts it: `next` or `current`, never retired. */
export type NewSigningKey = SigningKeyRecord & {
	readonly status: 'current' | 'next';
	readonly retiredAt: null;
	readonly publishUntil: null;
};

/** The JSON Web Key Set a `jwks_uri` serves. */
export interface Jwks {
	readonly keys: readonly PublicJwk[];
}
