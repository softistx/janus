/** The authorization server metadata document (RFC 8414). */

import type { OAuthServer } from '../server/create';
import {
	CLIENT_CREDENTIALS_GRANT,
	DEVICE_GRANT,
	TOKEN_EXCHANGE_GRANT,
} from '../store/types';

export interface AuthorizationServerMetadata {
	readonly issuer: string;
	readonly authorization_endpoint: string;
	readonly token_endpoint: string;
	readonly registration_endpoint?: string;
	readonly revocation_endpoint: string;
	readonly jwks_uri?: string;
	readonly device_authorization_endpoint?: string;
	readonly pushed_authorization_request_endpoint?: string;
	readonly require_pushed_authorization_requests?: true;
	readonly dpop_signing_alg_values_supported?: readonly string[];
	readonly introspection_endpoint?: string;
	readonly introspection_endpoint_auth_methods_supported?: readonly [
		'client_secret_basic',
	];
	readonly scopes_supported: readonly string[];
	readonly authorization_details_types_supported?: readonly string[];
	readonly response_types_supported: readonly ['code'];
	readonly response_modes_supported: readonly ['query'];
	readonly grant_types_supported: readonly string[];
	readonly token_endpoint_auth_methods_supported: readonly [
		'none',
		'client_secret_basic',
	];
	readonly revocation_endpoint_auth_methods_supported: readonly [
		'none',
		'client_secret_basic',
	];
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
		readonly deviceAuthorization?: string | undefined;
		readonly pushedAuthorizationRequest?: string | undefined;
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
			: {
					introspection_endpoint: urls.introspect,
					introspection_endpoint_auth_methods_supported: [
						'client_secret_basic',
					],
				}),
		...(urls.deviceAuthorization === undefined
			? {}
			: { device_authorization_endpoint: urls.deviceAuthorization }),
		...(urls.pushedAuthorizationRequest === undefined
			? {}
			: {
					pushed_authorization_request_endpoint:
						urls.pushedAuthorizationRequest,
				}),
		...(oauth.pushedAuthorizationRequests !== false &&
		oauth.pushedAuthorizationRequests.required
			? { require_pushed_authorization_requests: true as const }
			: {}),
		...(oauth.dpop === false
			? {}
			: { dpop_signing_alg_values_supported: oauth.dpop.algorithms }),
		scopes_supported: oauth.scopes,
		...(oauth.authorizationDetailsTypes.length === 0
			? {}
			: {
					authorization_details_types_supported:
						oauth.authorizationDetailsTypes,
				}),
		response_types_supported: ['code'],
		response_modes_supported: ['query'],
		grant_types_supported: [
			'authorization_code',
			'refresh_token',
			...(urls.deviceAuthorization === undefined ? [] : [DEVICE_GRANT]),
			...(oauth.tokenExchange ? [TOKEN_EXCHANGE_GRANT] : []),
			...(oauth.clientCredentials ? [CLIENT_CREDENTIALS_GRANT] : []),
		],
		token_endpoint_auth_methods_supported: ['none', 'client_secret_basic'],
		revocation_endpoint_auth_methods_supported: ['none', 'client_secret_basic'],
		code_challenge_methods_supported: ['S256'],
		authorization_response_iss_parameter_supported: true,
		client_id_metadata_document_supported: oauth.registration.metadataDocuments,
	};
}
