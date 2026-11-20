/** The caller of a client-only token (the `client_credentials` grant). */

import type { OAuthClientPrincipal } from '../../server/authenticate';

/**
 * A client acting for itself (`client_credentials`): no user. Told apart from
 * {@link BearerCaller} by `kind`. Only answered by `bearerCaller({ …,
 * clientCredentials: true })`.
 */
export interface ClientCredentialsCaller {
	readonly kind: 'client';
	/** The client's id: what to count calls by and record in an audit. */
	readonly id: string;
	/** The client's name (its id when the client is no longer stored). */
	readonly name: string;
	/** The token belongs to no user. */
	readonly userId: null;
	/** The OAuth client the token was issued to. */
	readonly clientId: string;
	/** What the client may do: the token's scopes that its grant still allows. */
	readonly scopes: readonly string[];
	readonly authorizationDetails: readonly [];
	/** A client-only token is bound to no object. */
	readonly bound: null;
}

/** The caller a client-only token makes. */
export const clientCaller = (
	principal: OAuthClientPrincipal,
): ClientCredentialsCaller => ({
	kind: 'client',
	id: principal.clientId,
	name: principal.clientName ?? principal.clientId,
	userId: null,
	clientId: principal.clientId,
	scopes: [...principal.scopes],
	authorizationDetails: [],
	bound: null,
});
