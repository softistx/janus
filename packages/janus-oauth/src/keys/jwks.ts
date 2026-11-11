import type { SigningKeyStore } from './store';
import type { Jwks, PublicJwk } from './types';

/**
 * The public members of a JWK and nothing else: a `d` that slipped into a
 * record is dropped here. Adapters use it too, so one list of members decides
 * what is public.
 */
export function publicMembers(
	jwk: Omit<PublicJwk, 'y'> & { readonly y?: string | undefined },
): PublicJwk {
	return {
		kty: jwk.kty,
		crv: jwk.crv,
		x: jwk.x,
		...(jwk.y === undefined ? {} : { y: jwk.y }),
		kid: jwk.kid,
		alg: jwk.alg,
		use: 'sig',
	};
}

/**
 * The JWKS to serve at `jwks_uri`: current, next, and retired keys not yet
 * past their `publishUntil`, public members only.
 */
export async function publicJwks(
	store: SigningKeyStore,
	now: Date,
): Promise<Jwks> {
	const keys = await store.findPublicKeys(now);
	return { keys: keys.map((key) => publicMembers(key.publicJwk)) };
}
