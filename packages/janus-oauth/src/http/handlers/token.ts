import { basicCredentials } from '../basic';
import { readForm } from '../body';
import { json, methodNotAllowed, type OAuthHandler } from '../respond';
import { guarded, type HandlerContext } from './context';

/**
 * `POST`, form body: the `authorization_code`, `refresh_token`, token exchange (RFC 8693) and device
 * (`urn:ietf:params:oauth:grant-type:device_code`, RFC 8628 §3.4) grants. A
 * `client_secret_basic` client authenticates in the Basic header; a public
 * client sends `client_id` in the body.
 */
export function tokenHandler(
	context: HandlerContext,
	/** The public token endpoint URL: what a DPoP proof's `htu` names. */
	url: string,
): OAuthHandler {
	return async (request) => {
		if (request.method !== 'POST') return methodNotAllowed('POST');
		return guarded(context, request, async () => {
			const credentials = basicCredentials(request);
			return json(
				await context.oauth.exchange(await readForm(request), credentials, {
					proof: request.headers.get('dpop'),
					method: request.method,
					url,
				}),
			);
		});
	};
}
