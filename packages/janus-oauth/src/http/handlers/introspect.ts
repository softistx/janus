import { OAuthError } from '../../server/errors';
import { readForm } from '../body';
import type { OAuthIntrospectionOptions } from '../endpoints';
import {
	errorResponse,
	json,
	methodNotAllowed,
	type OAuthHandler,
} from '../respond';
import { guarded, type HandlerContext } from './context';

/**
 * `POST`, form body: RFC 7662. The caller is checked by `authorize` first,
 * given a clone of the request (its body still unread); a refusal is a 401
 * `invalid_client` and nothing is introspected. An `authorize` that rejects
 * is a fault, never an admission: an `OAuthError` it throws is answered, any
 * other error is rethrown, as for every handler.
 */
export function introspectHandler(
	context: HandlerContext,
	authorize: OAuthIntrospectionOptions['authorize'],
): OAuthHandler {
	return async (request) => {
		if (request.method !== 'POST') return methodNotAllowed('POST');
		return guarded(context, request, async () => {
			const caller = await authorize(request.clone());
			const admitted =
				caller === true ||
				(typeof caller === 'object' &&
					caller !== null &&
					Array.isArray(caller.resources));
			if (!admitted) {
				const error = new OAuthError(
					'invalid_client',
					'the caller is not allowed to introspect tokens',
				);
				context.observe(error, request);
				return errorResponse(error, { clientAuthSent: true });
			}
			return json(
				await context.oauth.introspect(
					await readForm(request),
					caller === true ? {} : { resources: caller.resources },
				),
			);
		});
	};
}
