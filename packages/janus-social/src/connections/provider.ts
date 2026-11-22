/** The `SocialProvider` of one connection record, on the same engine as the presets. */

import type { SocialProvider } from '@softistx/janus';
import { providerError } from '../failure';
import { hostedDomainParams } from '../hosted-domain';
import { createOidcProvider } from '../oidc-engine';
import { connectionOf } from './callback';
import { DEFAULT_SCOPES } from './check';
import { claimNames, connectionIdentity } from './claims';
import type { IdTokenPolicy } from './id-token';
import { idTokenSteps } from './id-token-steps';
import type { ConnectionServers } from './server';
import type { OidcConnection } from './types';

/** What every provider of one facade shares. */
export interface ProviderWiring {
	readonly servers: ConnectionServers;
	/** This connection's redirect URI, already checked. */
	readonly redirectUri: string;
	/**
	 * `true` when each connection has its own redirect URI: a callback must
	 * then be bound to this connection (`callback.ts`). `false`: an unbound
	 * callback passes, one bound to another connection never does.
	 */
	readonly boundCallback: boolean;
}

/**
 * Refuses a callback that is not this connection's, before any request: one
 * bound to another connection (or to none, when each has its own redirect
 * URI), or one without `iss` when the record requires it. An error response
 * goes on without `iss` and is classified as usual (`denied` for
 * `access_denied`): the engine throws on it before any request. Only a
 * non-empty `error` is one, as in oauth4webapi: an empty `error=` beside a
 * code would otherwise lift the requirement.
 */
function checkCallback(
	connection: OidcConnection,
	wiring: ProviderWiring,
	callback: URLSearchParams,
): void {
	const named = connectionOf(callback);
	const foreign =
		named === undefined ? wiring.boundCallback : named !== connection.id;
	const unnamed =
		connection.requireIssParameter === true &&
		!callback.get('error') &&
		!callback.get('iss');
	if (foreign || unnamed) {
		throw providerError('the authorization response', 'refused');
	}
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
 * always set, so the signature is always verified. The provider holds no
 * `fetch` of its own: every request goes through the guarded transport of
 * the server lookup. Claims go through
 * `connectionIdentity`, never a preset's mapping.
 */
export function connectionProvider(
	connection: OidcConnection,
	wiring: ProviderWiring,
): SocialProvider {
	const policy = policyOf(connection);
	idTokenSteps(policy, async () => {}); // wiring errors surface here, not on a request
	const scopes = connection.scopes ?? DEFAULT_SCOPES;
	const provider = createOidcProvider({
		credentials: {
			clientId: connection.client.id,
			clientSecret: connection.client.secret,
			redirectUri: wiring.redirectUri,
		},
		security: connection,
		scopes: scopes.includes('openid') ? scopes : ['openid', ...scopes],
		...(connection.client.authentication === undefined
			? {}
			: { authentication: connection.client.authentication }),
		perRequestStepUp: true,
		...(connection.hostedDomain === undefined
			? {}
			: {
					hostedDomain: connection.hostedDomain,
					authorizationParams: hostedDomainParams(connection.hostedDomain),
				}),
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
		...(connection.userinfo === true
			? { userinfo: claimNames(connection.claims) }
			: {}),
		identity: (claims) =>
			connectionIdentity(connection, claims, 'the ID token'),
	});
	return {
		...provider,
		async exchange(flow) {
			checkCallback(connection, wiring, flow.callback);
			return provider.exchange(flow);
		},
	};
}
