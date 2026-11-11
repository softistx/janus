import { basicCredentials } from '../basic';
import { readForm } from '../body';
import { json, methodNotAllowed, type OAuthHandler } from '../respond';
import { guarded, type HandlerContext } from './context';

/**
 * `POST`, form body: the `authorization_code` and `refresh_token` grants. A
 * `client_secret_basic` client authenticates in the Basic header; a public
 * client sends `client_id` in the body.
 */
export function tokenHandler(context: HandlerContext): OAuthHandler {
	return async (request) => {
		if (request.method !== 'POST') return methodNotAllowed('POST');
		return guarded(context, request, async () => {
			const credentials = basicCredentials(request);
			return json(
				await context.oauth.exchange(await readForm(request), credentials),
			);
		});
	};
}
