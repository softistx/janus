/** Creating a client from the application's own code (an admin screen, a seed), as `registerClient` does for RFC 7591. */

import { hashOAuthSecret, mintOAuthSecret } from '../../secrets';
import { clientInfo, type OAuthClientInfo } from '../../server/client-auth';
import {
	OAUTH_CLIENT_GRANT_TYPES,
	type OAuthClientAuthMethod,
	type OAuthClientGrantType,
	type OAuthClientRecord,
	type OAuthStore,
} from '../../store/types';
import { backchannelUriProblem } from '../backchannel';
import { grantList } from '../client-metadata';
import { clientName } from '../client-name';
import { postLogoutProblem } from '../post-logout';
import { redirectUriProblem } from '../redirect-uri';
import { checkDetailTypes } from './details';
import { checkGrantTypes } from './grant-types';
import { checkClientScopes } from './scopes';

export interface OAuthNewClient {
	readonly name: string;
	/** At least one, unless `grantTypes` is given without `authorization_code` (a device-only client): then `[]` is fine. */
	readonly redirectUris: readonly string[];
	/**
	 * Where an RP-initiated logout may send the user back to
	 * (`post_logout_redirect_uris`): the same URI rules as `redirectUris`, at
	 * most ten, matched exactly. Never implied: absent or `[]` means none.
	 */
	readonly postLogoutRedirectUris?: readonly string[];
	/**
	 * Where the provider POSTs a logout token (`backchannel_logout_uri`,
	 * Back-Channel Logout 1.0): an absolute `https:` URL with no fragment or
	 * credentials. Never implied: absent means the client takes no back-channel
	 * logout. The delivery itself is `@softistx/janus-oidc`'s `backchannelLogout`.
	 */
	readonly backchannelLogoutUri?: string;
	/** The logout token must carry `sid` (`backchannel_logout_session_required`). Default `false`; needs `backchannelLogoutUri`. */
	readonly backchannelLogoutSessionRequired?: boolean;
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

/** `backchannelLogoutUri` and `backchannelLogoutSessionRequired`, a `TypeError` for either that is wrong. */
function checkBackchannel(client: OAuthNewClient): void {
	if (client.backchannelLogoutUri !== undefined) {
		const problem = backchannelUriProblem(client.backchannelLogoutUri);
		if (problem !== null) {
			throw new TypeError(`createClient: backchannelLogoutUri ${problem}`);
		}
	}
	const required = client.backchannelLogoutSessionRequired;
	if (required !== undefined && typeof required !== 'boolean') {
		throw new TypeError(
			'createClient: backchannelLogoutSessionRequired must be a boolean',
		);
	}
	if (required === true && client.backchannelLogoutUri === undefined) {
		throw new TypeError(
			'createClient: backchannelLogoutSessionRequired needs backchannelLogoutUri',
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
	const logoutProblem = postLogoutProblem(client.postLogoutRedirectUris ?? []);
	if (logoutProblem !== null) {
		throw new TypeError(
			`createClient: postLogoutRedirectUris: ${logoutProblem}`,
		);
	}
	checkBackchannel(client);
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
		...(client.postLogoutRedirectUris === undefined
			? {}
			: {
					postLogoutRedirectUris: [...new Set(client.postLogoutRedirectUris)],
				}),
		...(client.backchannelLogoutUri === undefined
			? {}
			: {
					backchannelLogoutUri: client.backchannelLogoutUri,
					backchannelLogoutSessionRequired:
						client.backchannelLogoutSessionRequired ?? false,
				}),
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
