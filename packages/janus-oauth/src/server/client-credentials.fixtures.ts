/** Specs only: a server with the `client_credentials` grant on, and the confidential client allowed to use it. */

import {
	confidentialId,
	confidentialSecret,
	otherResource,
	resource,
} from '../../test/flow';
import { jwtSetup } from '../jwt/jwt.fixtures';
import type { AccessTokenClaimsContext } from '../jwt/sign';
import { CLIENT_CREDENTIALS_GRANT } from '../store/types';
import type { OAuthEvent } from './events';

/** A resource that did not opt in to the grant. */
export const closedResource = 'https://api.example.test/closed';

/** `resource` and `otherResource` opt in; `closedResource` does not. */
export const openResources = {
	[resource]: { scopes: ['read', 'write'], clientCredentials: true },
	[otherResource]: { scopes: ['read'], clientCredentials: true },
	[closedResource]: { scopes: ['read'] },
};

export const request = (extra: Record<string, string> = {}) => ({
	// biome-ignore lint/style/useNamingConvention: the OAuth parameter name
	grant_type: CLIENT_CREDENTIALS_GRANT,
	...extra,
});
export const creds = {
	clientId: confidentialId,
	clientSecret: confidentialSecret,
};

/** A JWT server with the grant on, and the confidential client allowed to use it. */
export async function granted(
	options: {
		allowedScopes?: string[];
		defaultScopes?: string[];
		grantTypes?: string[] | null;
		events?: (e: OAuthEvent) => void;
		claims?: (c: AccessTokenClaimsContext) => Record<string, unknown>;
		server?: Parameters<typeof jwtSetup>[0];
	} = {},
) {
	const env = await jwtSetup(
		{
			clientCredentials: true,
			resources: openResources,
			defaultResource: resource,
			...(options.events === undefined ? {} : { events: options.events }),
			...options.server,
		},
		'ES256',
		options.claims,
	);
	const client = await env.store.findClient(confidentialId);
	if (client === null) throw new Error('fixture client missing');
	await env.store.upsertClient({
		...client,
		...(options.grantTypes === null
			? {}
			: {
					grantTypes: (options.grantTypes ?? [
						CLIENT_CREDENTIALS_GRANT,
					]) as never,
				}),
		allowedScopes: options.allowedScopes ?? ['read', 'write'],
		defaultScopes: options.defaultScopes ?? ['read'],
	});
	return env;
}
