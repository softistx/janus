/** Building the HTTP answers: JSON bodies, cache headers, RFC 6749 §5.2 errors. */

import { OAuthError } from '../server/errors';

/** Token answers, errors and registrations must never be cached (RFC 6749 §5.1). */
/** A fetch-style handler: any framework can mount it. */
export type OAuthHandler = (request: Request) => Promise<Response>;

const NO_STORE = { 'cache-control': 'no-store', pragma: 'no-cache' } as const;

export function json(
	body: unknown,
	status = 200,
	headers: Readonly<Record<string, string>> = {},
): Response {
	return new Response(JSON.stringify(body), {
		status,
		headers: {
			'content-type': 'application/json',
			...NO_STORE,
			...headers,
		},
	});
}

/** A public document (a metadata document): cacheable, readable from any origin. */
export function publicJson(body: unknown): Response {
	return new Response(JSON.stringify(body), {
		status: 200,
		headers: {
			'content-type': 'application/json',
			'cache-control': 'public, max-age=300',
			'access-control-allow-origin': '*',
		},
	});
}

export function empty(status: number): Response {
	return new Response(null, { status, headers: NO_STORE });
}

export function redirect(location: string): Response {
	return new Response(null, {
		status: 302,
		headers: { location, ...NO_STORE },
	});
}

export function methodNotAllowed(allow: string): Response {
	return json(
		{
			error: 'invalid_request',
			error_description: `use ${allow} on this endpoint`,
		},
		405,
		{ allow },
	);
}

export function notFound(): Response {
	return json({ error: 'not_found' }, 404);
}

/** What a client may learn of an `invalid_grant`: never which of its causes it was. */
const GRANT_DESCRIPTION =
	'the authorization grant is invalid, expired or revoked';

/**
 * The RFC 6749 §5.2 answer to an `OAuthError`: 400, 503 for `temporarily_unavailable`, or 401 with
 * `WWW-Authenticate: Basic` for every `invalid_client` of the token,
 * revocation and introspection endpoints (RFC 6749 §5.2), whether or not the
 * request sent an `Authorization` header (`clientAuthSent`). The description of an
 * `invalid_grant` is uniform: its causes (unknown token, other client, spent
 * token, revoked grant) are for your logs (`onError`), not for the caller.
 */
export function errorResponse(
	error: OAuthError,
	options: {
		readonly clientAuthSent?: boolean;
		/** Extra response headers, such as `DPoP-Nonce`. */
		readonly headers?: Readonly<Record<string, string>>;
	} = {},
): Response {
	const body = {
		error: error.code,
		error_description:
			error.code === 'invalid_grant' ? GRANT_DESCRIPTION : error.message,
	};
	if (error.code === 'invalid_client' && options.clientAuthSent === true) {
		return json(body, 401, { 'www-authenticate': 'Basic realm="oauth"' });
	}
	return json(body, error.status === 503 ? 503 : 400, options.headers);
}

export function isOAuthError(error: unknown): error is OAuthError {
	return error instanceof OAuthError;
}
