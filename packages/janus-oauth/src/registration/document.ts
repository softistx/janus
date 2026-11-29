/** What a client metadata document must say, checked. */

import { CLIENT_CREDENTIALS_GRANT, TOKEN_EXCHANGE_GRANT } from '../store/types';
import { clientName } from './client-name';
import { ClientMetadataError } from './errors';
import { postLogoutProblem } from './post-logout';
import { redirectUriProblem } from './redirect-uri';

export function describeDocument(
	clientId: string,
	document: unknown,
	hostname: string,
) {
	const fail = (message: string) =>
		new ClientMetadataError('invalid_document', clientId, message);
	if (
		typeof document !== 'object' ||
		document === null ||
		Array.isArray(document)
	) {
		throw fail('the document is not a JSON object');
	}
	const body = document as {
		readonly client_id?: unknown;
		readonly redirect_uris?: unknown;
		readonly post_logout_redirect_uris?: unknown;
		readonly token_endpoint_auth_method?: unknown;
		readonly client_name?: unknown;
		readonly grant_types?: unknown;
		readonly authorization_details_types?: unknown;
	};
	if (body.client_id !== clientId) {
		throw new ClientMetadataError(
			'client_id_mismatch',
			clientId,
			'client_id in the document is not the URL it was fetched from',
		);
	}
	const uris = body.redirect_uris;
	if (!Array.isArray(uris) || uris.length === 0 || uris.length > 20) {
		throw fail('redirect_uris must be a list of 1 to 20 URIs');
	}
	for (const uri of uris) {
		const problem =
			typeof uri === 'string' ? redirectUriProblem(uri) : 'is not a string';
		if (problem !== null) throw fail(`redirect_uris: a URI ${problem}`);
	}
	const logout = body.post_logout_redirect_uris;
	if (logout !== undefined) {
		const problem =
			Array.isArray(logout) && logout.every((uri) => typeof uri === 'string')
				? postLogoutProblem(logout)
				: 'must be a list of strings';
		if (problem !== null) {
			throw fail(`post_logout_redirect_uris: ${problem}`);
		}
	}
	const method = body.token_endpoint_auth_method;
	if (method !== undefined && method !== 'none') {
		throw fail('token_endpoint_auth_method must be none: a public client');
	}
	if (
		Array.isArray(body.grant_types) &&
		body.grant_types.includes(TOKEN_EXCHANGE_GRANT)
	) {
		throw fail(
			'grant_types: the token exchange grant is not offered to clients known by a metadata document',
		);
	}
	if (
		Array.isArray(body.grant_types) &&
		body.grant_types.includes(CLIENT_CREDENTIALS_GRANT)
	) {
		throw fail(
			'grant_types: the client_credentials grant is not offered to clients known by a metadata document',
		);
	}
	if (body.authorization_details_types !== undefined) {
		throw fail(
			'authorization_details_types is not offered to clients known by a metadata document',
		);
	}
	const name = clientName(body.client_name);
	if ('problem' in name) throw fail(name.problem);
	return {
		name: name.name ?? hostname,
		redirectUris: [...new Set(uris as string[])],
		postLogoutRedirectUris:
			logout === undefined ? undefined : [...new Set(logout as string[])],
	};
}
