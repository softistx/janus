/** Which grant types a client may use at the token and authorization endpoints. */

import type { OAuthClientGrantType, OAuthClientRecord } from '../store/types';
import {
	CLIENT_CREDENTIALS_GRANT,
	DEVICE_GRANT,
	TOKEN_EXCHANGE_GRANT,
} from '../store/types';
import type { Fail } from './errors';

/** What a client with no `grantTypes` list may use: the two browser grants. The device, token exchange and client credentials grants are never implied. */
export const DEFAULT_CLIENT_GRANTS: readonly OAuthClientGrantType[] = [
	'authorization_code',
	'refresh_token',
];

const GRANT_NAMES: ReadonlyMap<OAuthClientGrantType, string> = new Map([
	['authorization_code', 'authorization code'],
	['refresh_token', 'refresh token'],
	[DEVICE_GRANT, 'device authorization'],
	[TOKEN_EXCHANGE_GRANT, 'token exchange'],
	[CLIENT_CREDENTIALS_GRANT, 'client credentials'],
]);

/** The grant types a client may use: its list, or the default when it has none. */
export function clientGrantTypes(
	client: OAuthClientRecord,
): readonly OAuthClientGrantType[] {
	return client.grantTypes ?? DEFAULT_CLIENT_GRANTS;
}

/** Throws `unauthorized_client` through `fail` when the client's grant types leave out `grant`. */
export function assertClientGrant(
	client: OAuthClientRecord,
	grant: OAuthClientGrantType,
	failWith: Fail,
): void {
	if (!clientGrantTypes(client).includes(grant)) {
		throw failWith('unauthorized_client')(
			`this client is not registered for the ${GRANT_NAMES.get(grant)} grant`,
		);
	}
}

/** Whether a code or device exchange hands out a refresh token: a client with no `grantTypes` list and a request with no known client do, one whose list leaves out `refresh_token` does not. */
export function issuesRefreshToken(client: OAuthClientRecord | null): boolean {
	return client === null || clientGrantTypes(client).includes('refresh_token');
}
