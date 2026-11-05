/**
 * The flow cookie: the secret and contents of a flow in progress, kept by the
 * visitor's browser between the redirect to the provider and its callback.
 * `HttpOnly` and `SameSite=Lax` always — the callback is a top-level
 * navigation from the provider, which `Strict` would not carry the cookie
 * on — with the session cookie's `Path`, `Domain` and `Secure`.
 */

import type { Context } from '../context';
import type { SocialApi } from '../types';

/** The name of the flow cookie. */
export const FLOW_COOKIE = 'janus-social-flow';

/** `social.cookie`: how to set the flow cookie and clear it. */
export function socialCookie(
	context: Context,
): SocialApi<{ readonly type: string }, string, string>['social']['cookie'] {
	const { domain, path, secure } = context.config.cookie;
	const attributes = [
		`Path=${path}`,
		...(domain === null ? [] : [`Domain=${domain}`]),
		'HttpOnly',
		'SameSite=Lax',
		...(secure ? ['Secure'] : []),
	].join('; ');
	return {
		name: FLOW_COOKIE,
		serialize: (flow, expiresAt) =>
			`${FLOW_COOKIE}=${flow}; Expires=${expiresAt.toUTCString()}; ${attributes}`,
		clear: () =>
			`${FLOW_COOKIE}=; Expires=Thu, 01 Jan 1970 00:00:00 GMT; Max-Age=0; ${attributes}`,
	};
}
