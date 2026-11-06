import { readForm } from '../body';
import { empty, methodNotAllowed, type OAuthHandler } from '../respond';
import { clientAuthentication, guarded, type HandlerContext } from './context';

/** `POST`, form body: RFC 7009. */
export function revokeHandler(context: HandlerContext): OAuthHandler {
	return async (request) => {
		if (request.method !== 'POST') return methodNotAllowed('POST');
		const refused = clientAuthentication(context, request);
		if (refused !== null) return refused;
		return guarded(context, request, async () => {
			await context.oauth.revoke(await readForm(request));
			return empty(200);
		});
	};
}
