import { readJson } from '../body';
import { json, methodNotAllowed, type OAuthHandler } from '../respond';
import { guarded, type HandlerContext } from './context';

/** `POST`, JSON body: dynamic client registration (RFC 7591). */
export function registerHandler(context: HandlerContext): OAuthHandler {
	return async (request) => {
		if (request.method !== 'POST') return methodNotAllowed('POST');
		return guarded(context, request, async () =>
			json(await context.oauth.registerClient(await readJson(request)), 201),
		);
	};
}
