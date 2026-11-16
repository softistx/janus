/** Creating a client from the application's own code (an admin screen, a seed), as `registerClient` does for RFC 7591. */

import { hashOAuthSecret, mintOAuthSecret } from '../secrets';
import { clientInfo, type OAuthClientInfo } from '../server/client-auth';
import {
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
}

/** What `createClient` answers. */
export interface OAuthCreatedClient {
	readonly client: OAuthClientInfo;
	/** The plain secret of a `client_secret_basic` client, **returned this once**; `null` for a public client. */
	readonly clientSecret: string | null;
}

/** The grant list's own rules: it must leave the client one usable grant, and the token exchange grant needs a server that offers it and a confidential client. */
function checkExchangeGrant(
	client: OAuthNewClient,
	method: 'none' | 'client_secret_basic',
	tokenExchange: boolean,
): void {
	// A list that holds none of the code, device and token exchange grants is inert: refuse it.
	const listed = client.grantTypes;
	if (
		listed !== undefined &&
		!listed.includes('authorization_code') &&
		!listed.includes(DEVICE_GRANT) &&
		!listed.includes(TOKEN_EXCHANGE_GRANT)
	) {
		throw new TypeError(
			`createClient: grantTypes must hold authorization_code or ${DEVICE_GRANT} or ${TOKEN_EXCHANGE_GRANT}, else the client can use no grant (refresh_token alone, or [], is inert)`,
		);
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

/** The checks of a new client's fields: the cleaned name and the auth method, or a `TypeError`. */
function checkedNewClient(
	client: OAuthNewClient,
	dpop: boolean,
	tokenExchange: boolean,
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
	checkExchangeGrant(client, method, tokenExchange);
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
	},
	client: OAuthNewClient,
): Promise<OAuthCreatedClient> {
	const { name, method } = checkedNewClient(
		client,
		input.dpop === true,
		input.tokenExchange === true,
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
