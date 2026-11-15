import { basicCredentials } from '../basic';
import { readForm } from '../body';
import { json, methodNotAllowed, type OAuthHandler } from '../respond';
import { guarded, type HandlerContext } from './context';

/**
 * `POST`, form body: the pushed authorization request (RFC 9126 §2.1). A
 * `client_secret_basic` client authenticates in the Basic header; a public
 * client sends `client_id` in the body. Answers `201` with the `request_uri`
 * and `expires_in` (§2.2), `no-store`.
 */
export function parHandler(
	context: HandlerContext,
	/** The public `/par` URL: what a DPoP proof's `htu` names. */
	url: string,
): OAuthHandler {
	return async (request) => {
		if (request.method !== 'POST') return methodNotAllowed('POST');
		return guarded(context, request, async () => {
			const credentials = basicCredentials(request);
			const pushed = await context.oauth.pushAuthorizationRequest(
				await readForm(request),
				credentials,
				{ proof: request.headers.get('dpop'), method: request.method, url },
			);
			return json(
				{ request_uri: pushed.requestUri, expires_in: pushed.expiresIn },
				201,
			);
		});
	};
}
