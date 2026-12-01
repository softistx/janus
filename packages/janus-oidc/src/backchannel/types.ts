/** The public types of back-channel logout (OpenID Connect Back-Channel Logout 1.0). */

import type { Duration } from '@softistx/janus';
import type { SigningKeyStore } from '@softistx/janus-oauth';

/** Back-channel logout: how the logout tokens are delivered. Every member is optional: `{}` turns it on with the defaults. */
export interface OidcBackchannelLogoutOptions {
	/**
	 * The transport. Default: an address-guarded one (janus-oauth's
	 * `createGuardedFetch`): it resolves the host, refuses private, loopback
	 * and link-local addresses, and connects only to the addresses it checked,
	 * since the URIs come from client registrations. Inject your own to test or
	 * to route through a proxy. It is called with `redirect: 'manual'` and an
	 * abort signal.
	 */
	readonly fetch?: (input: string, init: RequestInit) => Promise<Response>;
	/** Opt in to the bare global `fetch`, with no address check: only where every `backchannel_logout_uri` is trusted (a private network, no dynamic registration). Ignored when `fetch` is given. Default `false`. */
	readonly allowPrivateAddresses?: boolean;
	/** How long one attempt may take. Default `'5s'`. */
	readonly timeout?: Duration;
	/** Attempts after the first when a client's server fails (a network error, a timeout, a 5xx, a 408 or a 429); a 4xx is final. `0` makes one attempt. Default `2`, at most `5`. */
	readonly retries?: number;
	/** The pause before the first retry, doubled for each next one. Default `'1s'`. */
	readonly retryDelay?: Duration;
	/** How long a logout token is valid. Default `'2m'`, at most `'10m'`. */
	readonly tokenLifetime?: Duration;
	/** How many clients are sent a token at the same time. Default `8`, from `1` to `64`. */
	readonly concurrency?: number;
	/** The clock, for the `iat` and `exp` of the tokens. Default: the system clock. */
	readonly now?: () => Date;
}

/** What `backchannelLogout` is asked: the user whose session ended, and the clients that hold one. */
export interface OidcBackchannelLogoutRequest {
	/** The user, as `sub` of the ID Tokens (the id `claims` is asked about). */
	readonly subject: string;
	/** The session that ended, as the `sid` of the user's session: the janus `session.id` of the Authenticated given to `approve` (the `sid` of the ID Tokens), or the explicit `sid` of the approval. Needed by the clients that registered `backchannel_logout_session_required`; without it those are skipped. Leave it out to log the user out of every session of those clients. */
	readonly sid?: string;
	/** The clients the user has a session with: this package does not keep sessions, the application's own records say which. A client with no `backchannel_logout_uri` is skipped. */
	readonly clientIds: readonly string[];
	/** The issuer's signing keys, for a server `tokenResponse` was not called for in this process (after a restart, or an issuer from `createOAuthIssuers`). Default: the keys given to `tokenResponse` for the server's issuer. */
	readonly keys?: SigningKeyStore;
}

/** Why a client was not sent a logout token. */
export type OidcBackchannelLogoutSkip =
	| 'unknownClient'
	| 'noUri'
	| 'sidRequired';

/** What happened to one client: `delivered` (a 2xx answer), `failed` (after the retries, or at once for a 4xx), or `skipped`. */
export interface OidcBackchannelLogoutResult {
	readonly clientId: string;
	readonly outcome: 'delivered' | 'failed' | 'skipped';
	/** Why it was skipped. */
	readonly reason?: OidcBackchannelLogoutSkip;
	/** How many POSTs were made; `0` when none was. */
	readonly attempts: number;
	/** The client's last HTTP status, when it answered. */
	readonly status?: number;
	/** What went wrong, for a `failed` one: `network`, `timeout`, `status <n>`, `store`, `signing`, `invalid uri` or `blocked` (the address guard refused the URI: final for a refused address, host or port, retried for a DNS failure). Never a raw message or a URI. */
	readonly error?: string;
}
