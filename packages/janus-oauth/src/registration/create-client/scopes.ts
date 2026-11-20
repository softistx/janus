/** The `client_credentials` scope lists of a new client. */

import { CLIENT_CREDENTIALS_GRANT } from '../../store/types';
import type { OAuthNewClient } from './index';

/** A scope list is strings with no space, and its own rules by the grant it serves. */
function checkScopeList(
	name: 'allowedScopes' | 'defaultScopes',
	scopes: readonly string[] | undefined,
): void {
	if (scopes === undefined) return;
	if (
		!Array.isArray(scopes) ||
		scopes.some(
			(scope) => typeof scope !== 'string' || scope === '' || /\s/.test(scope),
		)
	) {
		throw new TypeError(
			`createClient: ${name} must be a list of scopes (non-empty strings with no space)`,
		);
	}
}

/** The `client_credentials` scopes: only for a client that lists the grant, and the defaults within the allowed ones. */
export function checkClientScopes(client: OAuthNewClient): void {
	checkScopeList('allowedScopes', client.allowedScopes);
	checkScopeList('defaultScopes', client.defaultScopes);
	if (client.allowedScopes === undefined && client.defaultScopes === undefined)
		return;
	if (client.grantTypes?.includes(CLIENT_CREDENTIALS_GRANT) !== true) {
		throw new TypeError(
			'createClient: allowedScopes and defaultScopes are for the client_credentials grant: list it in grantTypes',
		);
	}
	const allowed = client.allowedScopes ?? [];
	if ((client.defaultScopes ?? []).some((scope) => !allowed.includes(scope))) {
		throw new TypeError(
			'createClient: defaultScopes must be within allowedScopes',
		);
	}
}
