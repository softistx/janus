/** The metadata checks of an RFC 7591 request: its shape, auth method (`none` or `client_secret_basic`), grants, response types and name. */

import { OAuthError } from '../server/errors';
import {
	CLIENT_CREDENTIALS_GRANT,
	DEVICE_GRANT,
	OAUTH_CLIENT_GRANT_TYPES,
	type OAuthClientGrantType,
	TOKEN_EXCHANGE_GRANT,
} from '../store/types';
import { backchannelUriProblem } from './backchannel';
import { clientName } from './client-name';

const GRANTS: readonly string[] = OAUTH_CLIENT_GRANT_TYPES;

/** `a, b and c` for the grant types a message names: the device one only when it is offered, the token exchange and client credentials ones only when `offerExchange` (never to dynamic registration). */
export function grantList(offerDevice: boolean, offerExchange = false): string {
	const names: readonly OAuthClientGrantType[] =
		OAUTH_CLIENT_GRANT_TYPES.filter(
			(grant) =>
				(offerDevice || grant !== DEVICE_GRANT) &&
				(offerExchange ||
					(grant !== TOKEN_EXCHANGE_GRANT &&
						grant !== CLIENT_CREDENTIALS_GRANT)),
		);
	return names.length < 3
		? names.join(', ')
		: `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;
}

export function invalid(description: string): OAuthError {
	return new OAuthError('invalid_client_metadata', description);
}

/** The fields of an RFC 7591 request this server reads; every value is untrusted. */
export interface ClientMetadata {
	readonly redirect_uris?: unknown;
	readonly post_logout_redirect_uris?: unknown;
	readonly backchannel_logout_uri?: unknown;
	readonly backchannel_logout_session_required?: unknown;
	readonly token_endpoint_auth_method?: unknown;
	readonly grant_types?: unknown;
	readonly response_types?: unknown;
	readonly client_name?: unknown;
	readonly require_pushed_authorization_requests?: unknown;
	readonly dpop_bound_access_tokens?: unknown;
	readonly authorization_details_types?: unknown;
}

export function stringList(
	body: ClientMetadata,
	key:
		| 'redirect_uris'
		| 'post_logout_redirect_uris'
		| 'grant_types'
		| 'response_types',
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

/** The back-channel logout members (Back-Channel Logout 1.0 §2.2): an `https:` URI and a boolean that needs it; `invalid_client_metadata` otherwise. */
function checkedBackchannel(
	metadata: ClientMetadata,
): { readonly uri: string; readonly sessionRequired: boolean } | undefined {
	const uri = metadata.backchannel_logout_uri;
	const required = metadata.backchannel_logout_session_required;
	if (required !== undefined && typeof required !== 'boolean') {
		throw invalid('backchannel_logout_session_required must be a boolean');
	}
	if (uri === undefined) {
		if (required === true) {
			throw invalid(
				'backchannel_logout_session_required needs backchannel_logout_uri',
			);
		}
		return undefined;
	}
	const problem = backchannelUriProblem(uri);
	if (problem !== null) throw invalid(`backchannel_logout_uri ${problem}`);
	return { uri: uri as string, sessionRequired: required === true };
}

/**
 * Checks the auth method, grants, response types and name; returns the grants
 * asked for and the cleaned name. The device grant's URN is accepted only
 * when `deviceGrant` is true (`deviceAuthorization.dynamicClients`), and
 * `dpop_bound_access_tokens: true` only when the server offers DPoP (`dpop`).
 */
export function checkedMetadata(
	metadata: ClientMetadata,
	deviceGrant: boolean,
	dpop: boolean,
): {
	readonly grants: readonly string[] | undefined;
	readonly name: string | null;
	readonly method: 'none' | 'client_secret_basic';
	readonly requirePar: boolean | undefined;
	readonly dpopBound: boolean | undefined;
	readonly backchannel:
		| { readonly uri: string; readonly sessionRequired: boolean }
		| undefined;
} {
	const method = metadata.token_endpoint_auth_method ?? 'none';
	if (method !== 'none' && method !== 'client_secret_basic') {
		throw invalid(
			'token_endpoint_auth_method must be none or client_secret_basic',
		);
	}
	const grants = stringList(metadata, 'grant_types');
	if (!deviceGrant && grants?.includes(DEVICE_GRANT) === true) {
		throw invalid(
			'grant_types: the device authorization grant is not offered to dynamically registered clients',
		);
	}
	if (grants?.includes(TOKEN_EXCHANGE_GRANT) === true) {
		throw invalid(
			'grant_types: the token exchange grant is not offered to dynamically registered clients',
		);
	}
	if (grants?.includes(CLIENT_CREDENTIALS_GRANT) === true) {
		throw invalid(
			'grant_types: the client_credentials grant is not offered to dynamically registered clients',
		);
	}
	if (grants?.some((grant) => !GRANTS.includes(grant)) === true) {
		throw invalid(`grant_types may only hold ${grantList(deviceGrant)}`);
	}
	const responses = stringList(metadata, 'response_types');
	if (responses?.some((type) => type !== 'code') === true) {
		throw invalid('response_types may only hold code');
	}
	const name = clientName(metadata.client_name);
	if ('problem' in name) throw invalid(name.problem);
	if (metadata.authorization_details_types !== undefined) {
		throw invalid(
			'authorization_details_types is not offered to dynamically registered clients',
		);
	}
	const requirePar = metadata.require_pushed_authorization_requests;
	if (requirePar !== undefined && typeof requirePar !== 'boolean') {
		throw invalid('require_pushed_authorization_requests must be a boolean');
	}
	const dpopBound = metadata.dpop_bound_access_tokens;
	if (dpopBound !== undefined && typeof dpopBound !== 'boolean') {
		throw invalid('dpop_bound_access_tokens must be a boolean');
	}
	if (dpopBound === true && !dpop) {
		throw invalid('dpop_bound_access_tokens: this server does not offer DPoP');
	}
	const backchannel = checkedBackchannel(metadata);
	return {
		grants,
		name: name.name,
		method,
		requirePar,
		dpopBound,
		backchannel,
	};
}
