/** Creating a client from the application's own code (an admin screen, a seed), as `registerClient` does for RFC 7591. */

import { hashOAuthSecret, mintOAuthSecret } from '../secrets';
import { clientInfo, type OAuthClientInfo } from '../server/client-auth';
import type {
	OAuthClientAuthMethod,
	OAuthClientGrantType,
	OAuthClientRecord,
	OAuthStore,
} from '../store/types';
import { clientName } from './client-name';
import { redirectUriProblem } from './redirect-uri';

export interface OAuthNewClient {
	readonly name: string;
	/** At least one, unless `grantTypes` is given without `authorization_code` (a device-only client): then `[]` is fine. */
	readonly redirectUris: readonly string[];
	/** Default `'none'`: a public client. `'client_secret_basic'` mints a secret. */
	readonly tokenEndpointAuthMethod?: OAuthClientAuthMethod;
	/** The grant types the client may use, recorded on it for an admin screen; absent means both. */
	readonly grantTypes?: readonly OAuthClientGrantType[];
}

/** What `createClient` answers. */
export interface OAuthCreatedClient {
	readonly client: OAuthClientInfo;
	/** The plain secret of a `client_secret_basic` client, **returned this once**; `null` for a public client. */
	readonly clientSecret: string | null;
}

/**
 * Stores a new `registered` client and answers it, with the plain secret when
 * it is confidential. A `TypeError` for a name or a redirect URI the rules
 * refuse (these come from your code, not from a caller).
 */
export async function createClient(
	input: { readonly store: OAuthStore; readonly now: Date },
	client: OAuthNewClient,
): Promise<OAuthCreatedClient> {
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
	for (const grant of client.grantTypes ?? []) {
		if (
			grant !== 'authorization_code' &&
			grant !== 'refresh_token' &&
			grant !== 'urn:ietf:params:oauth:grant-type:device_code'
		) {
			throw new TypeError(
				'createClient: grantTypes may only hold authorization_code, refresh_token and urn:ietf:params:oauth:grant-type:device_code',
			);
		}
	}
	const secret = method === 'none' ? null : mintOAuthSecret();
	const record: OAuthClientRecord = {
		id: mintOAuthSecret(),
		name: name.name,
		redirectUris: [...new Set(client.redirectUris)],
		source: 'registered',
		createdAt: input.now,
		expiresAt: null,
		...(client.grantTypes === undefined
			? {}
			: { grantTypes: [...new Set(client.grantTypes)] }),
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
