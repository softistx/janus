/** The record of an upstream OpenID Connect connection and the port that reads it. */

import type { OidcSecurityOptions } from '../options';
import type { FixedStepUp } from '../step-up';

/**
 * The signature algorithms an ID token may be signed with: asymmetric only.
 * `none` and the `HS*` family are not here, so they cannot be written; the
 * check refuses them at runtime too, for a record read from a database.
 */
export const CONNECTION_ALGORITHMS = [
	'RS256',
	'RS384',
	'RS512',
	'PS256',
	'PS384',
	'PS512',
	'ES256',
	'ES384',
	'ES512',
	'EdDSA',
] as const;

/** One of {@link CONNECTION_ALGORITHMS}. */
export type ConnectionAlgorithm = (typeof CONNECTION_ALGORITHMS)[number];

/**
 * Which e-mails of the identity provider count as proven:
 * - `'claimAndDomain'` (default): the `email_verified` claim is true and the
 *   address is in one of the connection's `domains`;
 * - `'domain'`: the address is in one of `domains` (for providers that do not
 *   send `email_verified`, such as Entra ID);
 * - `'claim'`: the claim alone. Opt-in; a tenant can then assert any address.
 */
export type EmailTrust = 'claimAndDomain' | 'domain' | 'claim';

/** The names of the ID token claims that fill the identity. Absent keys keep the standard names. */
export interface ClaimNames {
	readonly email?: string;
	readonly emailVerified?: string;
	readonly name?: string;
	readonly picture?: string;
}

/** The client this application is registered as at the identity provider. */
export interface ConnectionClient {
	/** The client id. */
	readonly id: string;
	/** The client secret. Never logged, never put in an error. */
	readonly secret: string;
	/** How the secret reaches the token endpoint. Absent: the method the server lists (`'post'` when it does, else `'basic'`), as for the presets. */
	readonly authentication?: 'post' | 'basic';
	/**
	 * The one algorithm the ID token must be signed with
	 * (`id_token_signed_response_alg`). Absent: any of `RS256`, `PS256`,
	 * `ES256` and `EdDSA`.
	 */
	readonly idTokenSignedResponseAlg?: ConnectionAlgorithm;
}

/**
 * An upstream OpenID Connect connection: one tenant's identity provider,
 * stored by the application and read through a {@link ConnectionSource}.
 */
export interface OidcConnection extends OidcSecurityOptions {
	/**
	 * The provider name: what the sign-in URL, the link records and the events
	 * carry (`/^[a-z][a-z0-9-]{0,31}$/`). **Never changed while accounts are
	 * linked**: a new issuer is a new id.
	 */
	readonly id: string;
	/** The issuer URL (`https`), whose discovery document is read. **Never changed while accounts are linked.** */
	readonly issuer: string;
	readonly client: ConnectionClient;
	/** Scopes to ask for; `openid` is always added. `['openid', 'email', 'profile']` when absent. */
	readonly scopes?: readonly string[];
	/**
	 * The e-mail domains this connection is the sign-in of, verified by the
	 * application (not by the identity provider). Lowercased and converted to
	 * punycode by the check. Unique across connections.
	 */
	readonly domains: readonly string[];
	/** `'claimAndDomain'` when absent. */
	readonly emailTrust?: EmailTrust;
	readonly claims?: ClaimNames;
	/** Held on every sign-in through this connection. */
	readonly stepUp?: FixedStepUp;
	/**
	 * `true` refuses an authorization response that carries no `iss`
	 * parameter (RFC 9207), whatever the provider's metadata advertises: the
	 * code is then never sent to a provider that did not issue it. Set it for
	 * a provider that sends `iss` (`advertisesIssParameter` says whether it
	 * advertises it). Absent or `false`: `iss` is required only when the
	 * metadata advertises it, and checked whenever it is present.
	 */
	readonly requireIssParameter?: boolean;
	/**
	 * `true` asks the issuer's userinfo endpoint, through the guarded fetch,
	 * once the ID token is verified, to fill the mapped claims (`email`,
	 * `emailVerified`, `name`, `picture`) the ID token lacks. The answer must
	 * carry the ID token's `sub`; a claim the ID token has is never replaced.
	 * Absent or `false`: userinfo is never called. The issuer must publish a
	 * `userinfo_endpoint`, and the access token must be a bearer one (no DPoP).
	 */
	readonly userinfo?: boolean;
	/**
	 * A bare domain (`acme.com`) the verified ID token's `hd` claim (Google
	 * Workspace's hosted domain) must equal, compared in its lowercase ASCII
	 * (punycode) form: a token with no `hd`, another one, a non-string or a
	 * Unicode one is refused with
	 * `PROVIDER_ERROR`. Also sent as the authorization request's `hd` hint,
	 * which only filters the account chooser: the check is what enforces.
	 * `hd` is read from the ID token only, never from userinfo. Absent: not
	 * consulted. Lowercased by `checkConnection`.
	 */
	readonly hostedDomain?: string;
	/**
	 * For your own bookkeeping (a version of the stored row, say);
	 * `janus-social` does not read it, since a record is read again on every
	 * resolve. A non-empty string or a non-negative integer when given.
	 */
	readonly revision?: string | number;
}

/**
 * Where the connections live: the application's own table, read-only here.
 * `null` is "no such connection"; a throw is a failure (the store is down) and
 * is never read as an absence.
 */
export interface ConnectionSource {
	findConnection(id: string): Promise<OidcConnection | null>;
	/** The one connection that owns this e-mail domain, or `null`. */
	findConnectionByDomain(domain: string): Promise<OidcConnection | null>;
}
