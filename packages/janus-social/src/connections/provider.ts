/** The `SocialProvider` of one connection record, on the same engine as the presets. */

import type { SocialProvider } from '@softistx/janus';
import { createOidcProvider } from '../oidc-engine';
import type { SocialFetch } from '../options';
import { connectionIdentity } from './claims';
import type { IdTokenPolicy } from './id-token';
import { idTokenSteps } from './id-token-steps';
import type { ConnectionServers } from './server';
import type { OidcConnection } from './types';

/** What every provider of one facade shares. */
export interface ProviderWiring {
	readonly servers: ConnectionServers;
	readonly redirectUri: string;
	readonly fetch?: SocialFetch | undefined;
	readonly timeout?: number | undefined;
}

/**
 * What the ID token must prove, read from a record that already passed
 * `checkConnection`. No `now`: oauth4webapi checks `exp` and `nbf` on the
 * system clock, and the claim checks must read that same clock; the facade's
 * `clock` option only drives the caches.
 */
function policyOf(connection: OidcConnection): IdTokenPolicy {
	return {
		issuer: connection.issuer,
		clientId: connection.client.id,
		algorithm: connection.client.idTokenSignedResponseAlg,
		stepUp: connection.stepUp,
	};
}

/**
 * Builds the provider of a record that passed `checkConnection` (call it
 * first: this trusts the record). Throws a `TypeError` when the ID token
 * steps cannot be wired from it, so the caller can refuse the record up
 * front rather than at request time.
 *
 * There is one way to build the exchange: the server, its transport and the
 * signature check all come from one `servers(connection)` lookup, since
 * oauth4webapi keys its key cache on that server object, and `idToken` is
 * always set, so the signature is always verified. Claims go through
 * `connectionIdentity`, never a preset's mapping.
 */
export function connectionProvider(
	connection: OidcConnection,
	wiring: ProviderWiring,
): SocialProvider {
	const policy = policyOf(connection);
	idTokenSteps(policy, async () => {}); // wiring errors surface here, not on a request
	const scopes = connection.scopes ?? [];
	return createOidcProvider({
		credentials: {
			clientId: connection.client.id,
			clientSecret: connection.client.secret,
			redirectUri: wiring.redirectUri,
			...(wiring.fetch === undefined ? {} : { fetch: wiring.fetch }),
			...(wiring.timeout === undefined ? {} : { timeout: wiring.timeout }),
		},
		security: connection,
		scopes: scopes.includes('openid') ? scopes : ['openid', ...scopes],
		authentication: connection.client.authentication ?? 'post',
		perRequestStepUp: true,
		...(connection.stepUp === undefined
			? {}
			: { fixedStepUp: connection.stepUp }),
		session: async () => {
			const found = await wiring.servers(connection);
			return {
				server: found.as,
				http: found.http,
				idToken: idTokenSteps(policy, found.verifySignature),
			};
		},
		identity: (claims) =>
			connectionIdentity(connection, claims, 'the ID token'),
	});
}
