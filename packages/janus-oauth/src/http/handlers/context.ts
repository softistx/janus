/** What every route handler of `createOAuthEndpoints` shares. */

import type { OAuthServer } from '../../server/create';
import { OAuthError } from '../../server/errors';
import { errorResponse } from '../respond';

export interface HandlerContext {
	readonly oauth: OAuthServer;
	/** Reports a refusal to the application's `onError`. */
	readonly observe: (error: OAuthError, request: Request) => void;
}

/** Runs a handler body: an `OAuthError` is answered, anything else rethrown. */
export async function guarded(
	context: HandlerContext,
	request: Request,
	run: () => Promise<Response>,
): Promise<Response> {
	try {
		return await run();
	} catch (error) {
		if (!(error instanceof OAuthError)) throw error;
		context.observe(error, request);
		return errorResponse(error, { clientAuthSent: false });
	}
}

/** The clients are public: client authentication in the header is refused, not ignored. */
export function clientAuthentication(
	context: HandlerContext,
	request: Request,
): Response | null {
	if (!request.headers.has('authorization')) return null;
	const error = new OAuthError(
		'invalid_client',
		'client authentication is not supported: clients are public (token_endpoint_auth_method "none"); send client_id in the body',
	);
	context.observe(error, request);
	return errorResponse(error, { clientAuthSent: true });
}
