/** What every route handler of `createOAuthEndpoints` shares. */

import type { OAuthServer } from '../../server/create';
import { OAuthError, UseDPoPNonceError } from '../../server/errors';
import { errorResponse } from '../respond';

export interface HandlerContext {
	readonly oauth: OAuthServer;
	/** Reports a refusal to the application's `onError`. */
	readonly observe: (error: OAuthError, request: Request) => void;
}

/**
 * Runs a handler body: an `OAuthError` is answered, anything else rethrown.
 * Every endpoint that runs through it offers client authentication, so an
 * `invalid_client` is a 401 with `WWW-Authenticate: Basic`.
 */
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
		return errorResponse(error, {
			clientAuthSent: true,
			...(error instanceof UseDPoPNonceError
				? { headers: { 'dpop-nonce': error.nonce } }
				: {}),
		});
	}
}
