import type { AuthorizationServerMetadata } from '../metadata';
import {
	methodNotAllowed,
	notFound,
	type OAuthHandler,
	publicJson,
} from '../respond';

/** `GET` the authorization server metadata (RFC 8414), at the one path the issuer implies. */
export function metadataHandler(
	document: AuthorizationServerMetadata,
	path: string,
): OAuthHandler {
	return async (request) => {
		if (request.method !== 'GET') return methodNotAllowed('GET');
		if (new URL(request.url).pathname !== path) return notFound();
		return publicJson(document);
	};
}
