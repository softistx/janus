import { OAuthError } from '../../server/errors';
import {
	errorResponse,
	methodNotAllowed,
	type OAuthHandler,
	redirect,
} from '../respond';
import type { HandlerContext } from './context';

export interface AuthorizeHandlerOptions {
	readonly consentUrl: string;
	readonly errorPage?: (
		error: OAuthError,
		request: Request,
	) => Response | Promise<Response>;
}

function consentLocation(consentUrl: string, requestId: string): string {
	const absolute = /^[a-z][a-z0-9+.-]*:/i.test(consentUrl);
	const url = new URL(consentUrl, 'https://placeholder.invalid');
	url.searchParams.set('request_id', requestId);
	return absolute ? url.toString() : `${url.pathname}${url.search}${url.hash}`;
}

/** `GET`: validates, keeps the request pending, redirects to the consent screen. */
export function authorizeHandler(
	context: HandlerContext,
	options: AuthorizeHandlerOptions,
): OAuthHandler {
	return async (request) => {
		if (request.method !== 'GET') return methodNotAllowed('GET');
		try {
			const pending = await context.oauth.authorize(
				new URL(request.url).searchParams,
			);
			return redirect(consentLocation(options.consentUrl, pending.requestId));
		} catch (error) {
			if (!(error instanceof OAuthError)) throw error;
			context.observe(error, request);
			if (error.redirectTo !== undefined) return redirect(error.redirectTo);
			if (options.errorPage !== undefined) {
				return options.errorPage(error, request);
			}
			return errorResponse(error);
		}
	};
}
