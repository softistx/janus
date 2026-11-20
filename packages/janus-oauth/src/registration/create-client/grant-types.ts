/** The grant list's own rules for a new client. */

import {
	CLIENT_CREDENTIALS_GRANT,
	DEVICE_GRANT,
	TOKEN_EXCHANGE_GRANT,
} from '../../store/types';
import type { OAuthNewClient } from './index';

/** The grant list's own rules: it must leave the client one usable grant, and the token exchange grant needs a server that offers it and a confidential client. */
export function checkGrantTypes(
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
