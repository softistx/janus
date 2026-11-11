/** The JSON answers of the discovery and userinfo endpoints. */

const NO_STORE = { 'cache-control': 'no-store', pragma: 'no-cache' } as const;

/** A userinfo answer: it names a user, so it is never cached. */
export function privateJson(
	body: unknown,
	status = 200,
	headers: Readonly<Record<string, string>> = {},
): Response {
	return new Response(JSON.stringify(body), {
		status,
		headers: { 'content-type': 'application/json', ...NO_STORE, ...headers },
	});
}

/** The discovery document: public, cacheable, readable from any origin. */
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

export const notFound = (): Response =>
	privateJson({ error: 'not_found' }, 404);

export const methodNotAllowed = (allow: string): Response =>
	privateJson(
		{
			error: 'invalid_request',
			error_description: `use ${allow} on this endpoint`,
		},
		405,
		{ allow },
	);
