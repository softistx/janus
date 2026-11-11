import { OAuthError } from '../../server/errors';
import { basicCredentials } from '../basic';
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
 * `POST`, form body: RFC 7662. The caller must first be a **confidential
 * client** that authenticated with `client_secret_basic` (else a 401
 * `invalid_client`); then `authorize` decides, given a clone of the request
 * (its body still unread) and the authenticated client. A refusal is a 401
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
			const credentials = basicCredentials(request);
			if (credentials === null) {
				throw new OAuthError(
					'invalid_client',
					'client authentication is required: send the client_id and client_secret of a confidential client in an HTTP Basic Authorization header',
				);
			}
			const copy = request.clone();
			const params = await readForm(request);
			const client = await context.oauth.authenticateClient(
				params,
				credentials,
				{ confidential: true },
			);
			if (client === null) {
				throw new OAuthError('invalid_client', 'client authentication failed');
			}
			const caller = await authorize(copy, client);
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
					params,
					caller === true ? {} : { resources: caller.resources },
				),
			);
		});
	};
}
