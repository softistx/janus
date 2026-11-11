/** The authorization server metadata document (RFC 8414). */

import type { OAuthServer } from '../server/create';

export interface AuthorizationServerMetadata {
	readonly issuer: string;
	readonly authorization_endpoint: string;
	readonly token_endpoint: string;
	readonly registration_endpoint?: string;
	readonly revocation_endpoint: string;
	readonly jwks_uri?: string;
	readonly introspection_endpoint?: string;
	readonly scopes_supported: readonly string[];
	readonly response_types_supported: readonly ['code'];
	readonly response_modes_supported: readonly ['query'];
	readonly grant_types_supported: readonly string[];
	readonly token_endpoint_auth_methods_supported: readonly ['none'];
	readonly revocation_endpoint_auth_methods_supported: readonly ['none'];
	readonly code_challenge_methods_supported: readonly ['S256'];
	readonly authorization_response_iss_parameter_supported: true;
	readonly client_id_metadata_document_supported: boolean;
}

/** `issuer` is exactly the one the server puts in every `iss` (RFC 8414 §3.3, RFC 9207). */
export function authorizationServerMetadata(
	oauth: OAuthServer,
	urls: {
		readonly authorize: string;
		readonly token: string;
		readonly register: string | undefined;
		readonly revoke: string;
		readonly jwks?: string | undefined;
		readonly introspect?: string | undefined;
	},
): AuthorizationServerMetadata {
	return {
		issuer: oauth.issuer,
		authorization_endpoint: urls.authorize,
		token_endpoint: urls.token,
		...(urls.register === undefined
			? {}
			: { registration_endpoint: urls.register }),
		revocation_endpoint: urls.revoke,
		...(urls.jwks === undefined ? {} : { jwks_uri: urls.jwks }),
		...(urls.introspect === undefined
			? {}
			: { introspection_endpoint: urls.introspect }),
		scopes_supported: oauth.scopes,
		response_types_supported: ['code'],
		response_modes_supported: ['query'],
		grant_types_supported: ['authorization_code', 'refresh_token'],
		token_endpoint_auth_methods_supported: ['none'],
		revocation_endpoint_auth_methods_supported: ['none'],
		code_challenge_methods_supported: ['S256'],
		authorization_response_iss_parameter_supported: true,
		client_id_metadata_document_supported: oauth.registration.metadataDocuments,
	};
}
