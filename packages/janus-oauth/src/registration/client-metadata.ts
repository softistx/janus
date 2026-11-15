/** The metadata checks of an RFC 7591 request: its shape, auth method (`none` or `client_secret_basic`), grants, response types and name. */

import { OAuthError } from '../server/errors';
import { clientName } from './client-name';

const GRANTS = [
	'authorization_code',
	'refresh_token',
	'urn:ietf:params:oauth:grant-type:device_code',
];

export function invalid(description: string): OAuthError {
	return new OAuthError('invalid_client_metadata', description);
}

/** The fields of an RFC 7591 request this server reads; every value is untrusted. */
export interface ClientMetadata {
	readonly redirect_uris?: unknown;
	readonly token_endpoint_auth_method?: unknown;
	readonly grant_types?: unknown;
	readonly response_types?: unknown;
	readonly client_name?: unknown;
}

export function stringList(
	body: ClientMetadata,
	key: 'redirect_uris' | 'grant_types' | 'response_types',
): readonly string[] | undefined {
	const value = body[key];
	if (value === undefined) return undefined;
	if (!Array.isArray(value) || value.some((item) => typeof item !== 'string')) {
		throw invalid(`${key} must be a list of strings`);
	}
	return value as string[];
}

/** The request body as metadata, or `invalid_client_metadata` when it is not a JSON object. */
export function asMetadata(body: unknown): ClientMetadata {
	if (typeof body !== 'object' || body === null || Array.isArray(body)) {
		throw invalid('the registration request must be a JSON object');
	}
	return body as ClientMetadata;
}

/** Checks the auth method, grants, response types and name; returns the grants asked for and the cleaned name. */
export function checkedMetadata(metadata: ClientMetadata): {
	readonly grants: readonly string[] | undefined;
	readonly name: string | null;
	readonly method: 'none' | 'client_secret_basic';
} {
	const method = metadata.token_endpoint_auth_method ?? 'none';
	if (method !== 'none' && method !== 'client_secret_basic') {
		throw invalid(
			'token_endpoint_auth_method must be none or client_secret_basic',
		);
	}
	const grants = stringList(metadata, 'grant_types');
	if (grants?.some((grant) => !GRANTS.includes(grant)) === true) {
		throw invalid(
			'grant_types may only hold authorization_code, refresh_token and urn:ietf:params:oauth:grant-type:device_code',
		);
	}
	const responses = stringList(metadata, 'response_types');
	if (responses?.some((type) => type !== 'code') === true) {
		throw invalid('response_types may only hold code');
	}
	const name = clientName(metadata.client_name);
	if ('problem' in name) throw invalid(name.problem);
	return { grants, name: name.name, method };
}
