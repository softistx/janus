/** The small option types `createOAuthServer` takes, apart from the options object. */

import type { Duration } from '@softistx/janus';
import type { OAuthDynamicRegistration } from '../registration/dynamic';
import type { OAuthMetadataDocumentOptions } from '../registration/metadata';
import type { OAuthAuthorizationDetailTypes } from './authorization-details/types';

/** The slice of an `@softistx/janus` instance the server reads: `janus()`'s result fits. */
export interface OAuthAuth {
	/** The signed-in user of a request, or `null`. */
	authenticate(request: Request | Headers): Promise<{
		readonly via: 'session';
		readonly user: { readonly id: string };
		readonly session: {
			readonly authenticatedAt: Date;
			readonly userId: string;
		};
	} | null>;
	/** A user by id, or `null`; checked on every token, so a deactivated user's tokens stop. */
	findUser(
		id: string,
	): Promise<{ readonly id: string; readonly active: boolean } | null>;
}

/** A protected API the server issues tokens for. */
export interface OAuthResource {
	/**
	 * The scopes a token for this resource may carry. May be empty only when
	 * the resource declares `authorizationDetails`: a request then needs at
	 * least one scope or one detail.
	 */
	readonly scopes: readonly string[];
	/**
	 * The authorization detail types (RFC 9396) a request for this resource may
	 * hold, each with the Standard Schema its details must match. A client
	 * still lists the types it may use (`authorizationDetailsTypes`).
	 */
	readonly authorizationDetails?: OAuthAuthorizationDetailTypes;
	/**
	 * Opts this resource in to the `client_credentials` grant (needs the
	 * server's `clientCredentials` option): a client-only token is issued for
	 * it, and the API behind it accepts such tokens (`bearerCaller`'s and
	 * `authenticate`'s `clientCredentials: true`). Default `false`: the grant
	 * is `invalid_target` for a resource that did not opt in, and
	 * `defaultResource` must opt in to serve as the default of this grant.
	 */
	readonly clientCredentials?: boolean;
}

export interface OAuthLifetimes {
	/** An authorization code. Default `'60s'`. */
	readonly code?: Duration;
	/** A pending authorization request, waiting for consent. Default `'10m'`. */
	readonly request?: Duration;
	/** An access token. Default `'1h'`. */
	readonly accessToken?: Duration;
	/** A refresh token, sliding: each rotation moves it forward. Default `'30d'`. */
	readonly refreshToken?: Duration;
	/** A device authorization (RFC 8628): how long its device code and user code live. Default `'10m'`. */
	readonly deviceCode?: Duration;
	/** The minimum interval between a device's polls; `slow_down` raises it by 5 s each time. Default `'5s'`. */
	readonly devicePollInterval?: Duration;
	/** A pushed authorization request (RFC 9126), from the push to its use at `/authorize`. Default `'60s'`, never longer than `request`. */
	readonly pushedRequest?: Duration;
	/** The cap no rotation passes, counted from the grant's first token. Default `'90d'`, never below `refreshToken`. */
	readonly refreshTokenMax?: Duration;
	/**
	 * How long after its rotation a refresh token is still answered with a new
	 * pair, for a client that refreshes twice at once. Default `0`, off; at most
	 * `'60s'`. A stolen token used inside it is not detected: keep it to a few
	 * seconds. At most 20 uses of one spent token are tolerated. Needs a store
	 * with `claimRefreshReuse`.
	 */
	readonly refreshReuseGrace?: Duration;
}

/** How clients become known besides `store.upsertClient`. Nothing is on unless named. */
export interface OAuthRegistration {
	/**
	 * Dynamic Client Registration (RFC 7591), `registerClient()`: `'off'` (the
	 * default), `'open'`, or `{ redirectUris }` to accept only those redirect
	 * URIs.
	 */
	readonly dynamic?: OAuthDynamicRegistration;
	/**
	 * Client ID Metadata Documents: a `client_id` that is an https URL is
	 * fetched on `authorize`, once per cache lifetime. `true` for the defaults,
	 * or the fetcher's options (host allow-list, transport, caps).
	 */
	readonly metadataDocuments?: boolean | OAuthMetadataDocumentOptions;
}
