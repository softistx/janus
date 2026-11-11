import { calculateJwkThumbprint, exportJWK, generateKeyPair } from 'jose';
import type {
	NewSigningKey,
	PrivateJwk,
	PublicJwk,
	SigningAlg,
	SigningKeyStatus,
} from './types';

/**
 * A fresh key pair as a record, its `kid` the RFC 7638 thumbprint of the
 * public JWK. `activateAt` is when a `next` key is due, or `now` for a
 * `current` one.
 */
export async function generateSigningKey(options: {
	readonly alg: SigningAlg;
	readonly status: Extract<SigningKeyStatus, 'current' | 'next'>;
	readonly now: Date;
	readonly activateAt: Date;
}): Promise<NewSigningKey> {
	const { alg, status, now, activateAt } = options;
	const { publicKey, privateKey } = await generateKeyPair(alg, {
		extractable: true,
		...(alg === 'EdDSA' ? { crv: 'Ed25519' } : {}),
	});
	const bare = await exportJWK(publicKey);
	const kid = await calculateJwkThumbprint(bare);
	const publicJwk = { ...bare, kid, alg, use: 'sig' } as PublicJwk;
	const privateJwk = {
		...(await exportJWK(privateKey)),
		kid,
		alg,
		use: 'sig',
	} as PrivateJwk;
	return {
		kid,
		alg,
		status,
		publicJwk,
		privateJwk,
		createdAt: new Date(now.getTime()),
		activateAt: new Date(activateAt.getTime()),
		activatedAt: status === 'current' ? new Date(now.getTime()) : null,
		retiredAt: null,
		publishUntil: null,
	};
}
