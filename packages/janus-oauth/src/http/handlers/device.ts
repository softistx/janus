import { basicCredentials } from '../basic';
import { readForm } from '../body';
import { json, methodNotAllowed, type OAuthHandler } from '../respond';
import { guarded, type HandlerContext } from './context';

/**
 * `POST`, form body: the device authorization request (RFC 8628 §3.1). A
 * `client_secret_basic` client authenticates in the Basic header; a public
 * client sends `client_id` in the body. Answers the codes (§3.2), `no-store`.
 */
export function deviceHandler(context: HandlerContext): OAuthHandler {
	return async (request) => {
		if (request.method !== 'POST') return methodNotAllowed('POST');
		return guarded(context, request, async () => {
			const credentials = basicCredentials(request);
			return json(
				await context.oauth.authorizeDevice(
					await readForm(request),
					credentials,
				),
			);
		});
	};
}
