import { methodNotAllowed, type OAuthHandler, publicJson } from '../respond';

/** `GET` the JWKS (RFC 7517) of the signing keys: cacheable five minutes, readable from any origin. */
export function jwksHandler(jwks: () => Promise<unknown>): OAuthHandler {
	return async (request) => {
		if (request.method !== 'GET') return methodNotAllowed('GET');
		return publicJson(await jwks());
	};
}
