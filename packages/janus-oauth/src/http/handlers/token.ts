import { readForm } from '../body';
import { json, methodNotAllowed, type OAuthHandler } from '../respond';
import { clientAuthentication, guarded, type HandlerContext } from './context';

/** `POST`, form body: the `authorization_code` and `refresh_token` grants. */
export function tokenHandler(context: HandlerContext): OAuthHandler {
	return async (request) => {
		if (request.method !== 'POST') return methodNotAllowed('POST');
		const refused = clientAuthentication(context, request);
		if (refused !== null) return refused;
		return guarded(context, request, async () =>
			json(await context.oauth.exchange(await readForm(request))),
		);
	};
}
