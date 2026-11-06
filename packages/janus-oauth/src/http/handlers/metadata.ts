import {
	methodNotAllowed,
	notFound,
	type OAuthHandler,
	publicJson,
} from '../respond';

/** `GET` the authorization server metadata (RFC 8414), at the one path the issuer implies. */
export function metadataHandler(
	document: Parameters<typeof publicJson>[0],
	path: string,
): OAuthHandler {
	return async (request) => {
		if (request.method !== 'GET') return methodNotAllowed('GET');
		if (new URL(request.url).pathname !== path) return notFound();
		return publicJson(document);
	};
}
