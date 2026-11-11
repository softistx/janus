/**
 * What the signing-key port refuses. Each `@ts-expect-error` is a mistake that must not compile. Checked by
 * `bun check`, never run.
 */

import {
	type NewSigningKey,
	type PrivateJwk,
	type PublicJwk,
	rotateSigningKeys,
	type SigningKeyStore,
} from '../../../src/index';
import { keys } from '../setup';

// Signing keys: the algorithm is ES256 or EdDSA.
const rs256: Parameters<typeof rotateSigningKeys>[1] = {
	now: new Date(),
	lead: '1h',
	retireAfter: '2h',
	// @ts-expect-error RS256 is not a SigningAlg this package generates
	alg: 'RS256',
};
void rs256;
// ES256 (the default) and EdDSA keep compiling.
rotateSigningKeys(keys, { now: new Date(), lead: '1h', retireAfter: '2h' });
rotateSigningKeys(keys, {
	now: new Date(),
	lead: '1h',
	retireAfter: '2h',
	alg: 'EdDSA',
});

// A signing-key store has all four methods; promote is the atomic one.
// @ts-expect-error a store missing promote is not a SigningKeyStore
const noPromote: SigningKeyStore = {
	findKeys: keys.findKeys,
	findCurrentKey: keys.findCurrentKey,
	findPublicKeys: keys.findPublicKeys,
	insertKey: keys.insertKey,
	retire: keys.retire,
};
void noPromote;

// A private JWK is not a public one: `d` must not travel into a JWKS.
const privateJwk: PrivateJwk = {
	kty: 'EC',
	crv: 'P-256',
	x: 'x',
	y: 'y',
	kid: 'k',
	alg: 'ES256',
	use: 'sig',
	d: 'secret',
};
// @ts-expect-error a PrivateJwk carries d, so it is refused where a PublicJwk is expected
const published: PublicJwk = privateJwk;
void published;

// A new key is current or next, never already retired.
declare const publicJwk: PublicJwk;
declare const secretJwk: PrivateJwk;
const fresh: NewSigningKey = {
	kid: 'k',
	alg: 'ES256',
	status: 'next',
	publicJwk,
	privateJwk: secretJwk,
	createdAt: new Date(),
	activateAt: new Date(),
	activatedAt: null,
	retiredAt: null,
	publishUntil: null,
};
const retired: NewSigningKey = {
	...fresh,
	// @ts-expect-error a new key is current or next, never retired
	status: 'retired',
};
void retired;
