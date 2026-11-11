import { basicCredentials } from '../basic';
import { readForm } from '../body';
import { empty, methodNotAllowed, type OAuthHandler } from '../respond';
import { guarded, type HandlerContext } from './context';

/** `POST`, form body: RFC 7009. A `client_secret_basic` client authenticates in the Basic header. */
export function revokeHandler(context: HandlerContext): OAuthHandler {
	return async (request) => {
		if (request.method !== 'POST') return methodNotAllowed('POST');
		return guarded(context, request, async () => {
			const credentials = basicCredentials(request);
			await context.oauth.revoke(await readForm(request), credentials);
			return empty(200);
		});
	};
}
