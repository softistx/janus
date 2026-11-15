/** The shape of a pushed request's `request_uri` and of the id it is stored under. */

import { hashOAuthSecret } from '../../secrets';

/** Every `request_uri` this server issues starts with it (RFC 9126 §2.2). */
export const REQUEST_URI_PREFIX = 'urn:ietf:params:oauth:request_uri:';

/** The store id of a pushed request; a pending request's id never starts with it. */
export const PAR_ID_PREFIX = 'par:';

/** Whether `id` names a pushed request, which `request` and `decide` never treat as pending. */
export function isPushedId(id: string): boolean {
	return id.startsWith(PAR_ID_PREFIX);
}

/** The store id a `request_uri` names, or `null` when it is not one this server could have issued. */
export function pushedIdOf(requestUri: string): string | null {
	if (!requestUri.startsWith(REQUEST_URI_PREFIX)) return null;
	const secret = requestUri.slice(REQUEST_URI_PREFIX.length);
	return secret === '' ? null : PAR_ID_PREFIX + hashOAuthSecret(secret);
}
