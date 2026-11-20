/** Creating a client from the application's own code (an admin screen, a seed), as `registerClient` does for RFC 7591. */

import { hashOAuthSecret, mintOAuthSecret } from '../secrets';
import { clientInfo, type OAuthClientInfo } from '../server/client-auth';
import {
	CLIENT_CREDENTIALS_GRANT,
	DEVICE_GRANT,
	OAUTH_CLIENT_GRANT_TYPES,
	type OAuthClientAuthMethod,
	type OAuthClientGrantType,
	type OAuthClientRecord,
	type OAuthStore,
	TOKEN_EXCHANGE_GRANT,
} from '../store/types';
import { grantList } from './client-metadata';
import { clientName } from './client-name';
import { redirectUriProblem } from './redirect-uri';

export interface OAuthNewClient {
	readonly name: string;
	/** At least one, unless `grantTypes` is given without `authorization_code` (a device-only client): then `[]` is fine. */
	readonly redirectUris: readonly string[];
	/** Default `'none'`: a public client. `'client_secret_basic'` mints a secret. */
	readonly tokenEndpointAuthMethod?: OAuthClientAuthMethod;
	/**
	 * The grant types the client may use, **enforced** at the authorization and
	 * token endpoints. Absent means `authorization_code` and `refresh_token`.
	 * List `refresh_token` to let the client refresh; the device grant is never
	 * implied, nor is the token exchange URN (RFC 8693), which needs a
	 * confidential client and the server's `tokenExchange` option. A list with
	 * none of `authorization_code`, the device URN and the token exchange URN
	 * (`[]`, `['refresh_token']`) is a `TypeError`.
	 */
	readonly grantTypes?: readonly OAuthClientGrantType[];
	/**
	 * Make the client push its authorization requests (RFC 9126 §6.2):
	 * `/authorize` then refuses a request without a `request_uri`. Needs the
	 * server's `pushedAuthorizationRequests` option, else the client cannot be
	 * served at `/authorize`.
	 */
	readonly requirePushedAuthorizationRequests?: boolean;
	/**
	 * Make the client use DPoP-bound access tokens (RFC 9449 §5.2): the token
	 * endpoint refuses its requests without a proof. Needs the server's `dpop`
	 * option, else a token request of this client is a `TypeError`.
	 */
	readonly dpopBoundAccessTokens?: boolean;
	/**
	 * The authorization detail types (RFC 9396) the client may use; each must
	 * be declared by a resource (`resources[url].authorizationDetails`), else a
	 * `TypeError`. Never implied: absent or `[]` means the client may use none.
	 */
	readonly authorizationDetailsTypes?: readonly string[];
	/**
	 * The scopes the client may ask for at the `client_credentials` grant, non-empty
	 * strings without a space; one a resource does not offer is cut at the
	 * request. Never implied: absent or `[]` means none, so every
	 * `client_credentials` request of this client is `invalid_scope`. Only with
	 * `grantTypes` listing `client_credentials`, else a `TypeError`.
	 */
	readonly allowedScopes?: readonly string[];
	/**
	 * The scopes a `client_credentials` request with no `scope` gets: a subset
	 * of `allowedScopes`. Same rules as `allowedScopes`.
	 */
	readonly defaultScopes?: readonly string[];
}

/** What `createClient` answers. */
export interface OAuthCreatedClient {
	readonly client: OAuthClientInfo;
	/** The plain secret of a `client_secret_basic` client, **returned this once**; `null` for a public client. */
	readonly clientSecret: string | null;
}

/** The grant list's own rules: it must leave the client one usable grant, and the token exchange grant needs a server that offers it and a confidential client. */
function checkGrantTypes(
	client: OAuthNewClient,
	method: 'none' | 'client_secret_basic',
	tokenExchange: boolean,
	clientCredentials: boolean,
): void {
	// A list that holds none of the code, device, token exchange and client credentials grants is inert: refuse it.
	const listed = client.grantTypes;
	if (
		listed !== undefined &&
		!listed.includes('authorization_code') &&
		!listed.includes(DEVICE_GRANT) &&
		!listed.includes(TOKEN_EXCHANGE_GRANT) &&
		!listed.includes(CLIENT_CREDENTIALS_GRANT)
	) {
		throw new TypeError(
			`createClient: grantTypes must hold authorization_code or ${DEVICE_GRANT} or ${TOKEN_EXCHANGE_GRANT} or ${CLIENT_CREDENTIALS_GRANT}, else the client can use no grant (refresh_token alone, or [], is inert)`,
		);
	}
	if (listed?.includes(CLIENT_CREDENTIALS_GRANT) === true) {
		if (!clientCredentials) {
			throw new TypeError(
				'createClient: grantTypes lists the client_credentials grant, which needs the server to offer it (the clientCredentials option of createOAuthServer)',
			);
		}
		if (method !== 'client_secret_basic') {
			throw new TypeError(
				'createClient: the client_credentials grant needs a confidential client (tokenEndpointAuthMethod: client_secret_basic)',
			);
		}
	}
	if (listed?.includes(TOKEN_EXCHANGE_GRANT) === true) {
		if (!tokenExchange) {
			throw new TypeError(
				'createClient: grantTypes lists the token exchange grant, which needs the server to offer it (the tokenExchange option of createOAuthServer)',
			);
		}
		if (method !== 'client_secret_basic') {
			throw new TypeError(
				'createClient: the token exchange grant needs a confidential client (tokenEndpointAuthMethod: client_secret_basic)',
			);
		}
	}
}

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
function checkClientScopes(client: OAuthNewClient): void {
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

/** The detail types a client lists must be strings that a resource declares. */
function checkDetailTypes(
	listed: readonly string[] | undefined,
	declared: readonly string[],
): void {
	if (listed === undefined) return;
	if (
		!Array.isArray(listed) ||
		listed.some((type) => typeof type !== 'string')
	) {
		throw new TypeError(
			'createClient: authorizationDetailsTypes must be a list of strings',
		);
	}
	if (listed.some((type) => !declared.includes(type))) {
		throw new TypeError(
			'createClient: authorizationDetailsTypes lists a type no resource declares (resources[url].authorizationDetails of createOAuthServer)',
		);
	}
}

/** The checks of a new client's fields: the cleaned name and the auth method, or a `TypeError`. */
function checkedNewClient(
	client: OAuthNewClient,
	dpop: boolean,
	tokenExchange: boolean,
	clientCredentials: boolean,
	detailTypes: readonly string[],
): { readonly name: string; readonly method: 'none' | 'client_secret_basic' } {
	const name = clientName(client.name);
	if ('problem' in name) throw new TypeError(`createClient: ${name.problem}`);
	if (name.name === null) throw new TypeError('createClient: name is required');
	// A client with no authorization code grant never redirects a browser: it may list none.
	const redirects =
		client.grantTypes === undefined ||
		client.grantTypes.includes('authorization_code');
	if (redirects && client.redirectUris.length === 0) {
		throw new TypeError('createClient: redirectUris needs at least one URI');
	}
	for (const uri of client.redirectUris) {
		const problem = redirectUriProblem(uri);
		if (problem !== null) {
			throw new TypeError(`createClient: redirectUris: a URI ${problem}`);
		}
	}
	const method = client.tokenEndpointAuthMethod ?? 'none';
	if (method !== 'none' && method !== 'client_secret_basic') {
		throw new TypeError(
			'createClient: tokenEndpointAuthMethod must be none or client_secret_basic',
		);
	}
	if (
		client.requirePushedAuthorizationRequests !== undefined &&
		typeof client.requirePushedAuthorizationRequests !== 'boolean'
	) {
		throw new TypeError(
			'createClient: requirePushedAuthorizationRequests must be a boolean',
		);
	}
	if (
		client.dpopBoundAccessTokens !== undefined &&
		typeof client.dpopBoundAccessTokens !== 'boolean'
	) {
		throw new TypeError(
			'createClient: dpopBoundAccessTokens must be a boolean',
		);
	}
	if (client.dpopBoundAccessTokens === true && !dpop) {
		throw new TypeError(
			'createClient: dpopBoundAccessTokens needs the server to offer DPoP (the dpop option of createOAuthServer)',
		);
	}
	for (const grant of client.grantTypes ?? []) {
		if (!OAUTH_CLIENT_GRANT_TYPES.includes(grant)) {
			throw new TypeError(
				`createClient: grantTypes may only hold ${grantList(true, true)}`,
			);
		}
	}
	checkGrantTypes(client, method, tokenExchange, clientCredentials);
	checkClientScopes(client);
	checkDetailTypes(client.authorizationDetailsTypes, detailTypes);
	return { name: name.name, method };
}

/**
 * Stores a new `registered` client and answers it, with the plain secret when
 * it is confidential. A `TypeError` for a name or a redirect URI the rules
 * refuse (these come from your code, not from a caller).
 */
export async function createClient(
	input: {
		readonly store: OAuthStore;
		readonly now: Date;
		/** Does the server offer DPoP (`options.dpop`)? A bound client needs it. */
		readonly dpop?: boolean;
		/** Does the server offer token exchange (`options.tokenExchange`)? A client listing the grant needs it. */
		readonly tokenExchange?: boolean;
		/** Does the server offer the client credentials grant (`options.clientCredentials`)? A client listing the grant needs it. */
		readonly clientCredentials?: boolean;
		/** The detail types the server's resources declare (`oauth.authorizationDetailsTypes`). */
		readonly authorizationDetailsTypes?: readonly string[];
	},
	client: OAuthNewClient,
): Promise<OAuthCreatedClient> {
	const { name, method } = checkedNewClient(
		client,
		input.dpop === true,
		input.tokenExchange === true,
		input.clientCredentials === true,
		input.authorizationDetailsTypes ?? [],
	);
	const secret = method === 'none' ? null : mintOAuthSecret();
	const record: OAuthClientRecord = {
		id: mintOAuthSecret(),
		name,
		redirectUris: [...new Set(client.redirectUris)],
		source: 'registered',
		createdAt: input.now,
		expiresAt: null,
		...(client.grantTypes === undefined
			? {}
			: { grantTypes: [...new Set(client.grantTypes)] }),
		...(client.requirePushedAuthorizationRequests === undefined
			? {}
			: {
					requirePushedAuthorizationRequests:
						client.requirePushedAuthorizationRequests,
				}),
		...(client.dpopBoundAccessTokens === undefined
			? {}
			: { dpopBoundAccessTokens: client.dpopBoundAccessTokens }),
		...(client.authorizationDetailsTypes === undefined ||
		client.authorizationDetailsTypes.length === 0
			? {}
			: {
					authorizationDetailsTypes: [
						...new Set(client.authorizationDetailsTypes),
					],
				}),
		...(client.allowedScopes === undefined
			? {}
			: { allowedScopes: [...new Set(client.allowedScopes)] }),
		...(client.defaultScopes === undefined
			? {}
			: { defaultScopes: [...new Set(client.defaultScopes)] }),
		...(secret === null
			? {}
			: {
					tokenEndpointAuthMethod: method,
					secretHash: hashOAuthSecret(secret),
				}),
	};
	await input.store.upsertClient(record);
	return { client: clientInfo(record), clientSecret: secret };
}
