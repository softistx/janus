/** The callers of a user: an API key or an OAuth grant. */

import type { OAuthPrincipal } from '../../server/authenticate';
import type { OAuthAuthorizationDetail } from '../../server/authorization-details/types';
import type { OAuthBound, OAuthTokenActor } from '../../store/types';

/** The key a request authenticated with, as far as the caller needs: an `@softistx/janus` key fits. */
export interface BearerApiKey {
	readonly id: string;
	readonly name: string;
	/** `null` for an unscoped key, which holds every scope of the resource. */
	readonly scopes: readonly string[] | null;
	readonly bound: OAuthBound | null;
}

/**
 * The slice of an `@softistx/janus` instance the caller reads: `janus()`'s
 * result fits, configured with `apiKeys`. Only its `Authorization: Bearer`
 * key is read; a session is refused.
 */
export interface BearerAccounts {
	authenticate(
		request: Request,
		options: { readonly apiKey: true },
	): Promise<
		| { readonly via: 'session' }
		| {
				readonly via: 'apiKey';
				readonly user: { readonly id: string };
				readonly apiKey: BearerApiKey;
		  }
		| null
	>;
}

/** Who is calling: an API key, or an OAuth grant through its access token. */
export interface BearerCaller {
	readonly kind: 'api-key' | 'oauth';
	/** The key's id, or the grant's: what to count calls by and record in an audit. */
	readonly id: string;
	/** The key's name, or the OAuth client's (its id when the client is no longer stored). */
	readonly name: string;
	/** The user the key or the grant belongs to; for a client-only token (`subjectType` `'client'`) the client's own id, not a person: do not look it up as a user. */
	readonly userId: string;
	/** What the caller may do: the key's scopes (every scope of the resource for an unscoped key), or the token's that the grant still allows. */
	readonly scopes: readonly string[];
	/** The RFC 9396 authorization details the token holds that the grant still allows; `[]` for an API key and for a token with none. Enforce each one. */
	readonly authorizationDetails: readonly OAuthAuthorizationDetail[];
	/** The one object the key or grant acts in; `null` for none. Pin the request to it. */
	readonly bound: OAuthBound | null;
	/** Who acts for the user when the token was delegated (RFC 8693); absent for a key and for a token held by the user's own client. */
	readonly actor?: OAuthTokenActor;
	/** `'client'` for a `client_credentials` token (no user: `userId` is the client id); absent means a user or a key. */
	readonly subjectType?: 'client';
}

/** The caller an API key makes; an unscoped key holds `resourceScopes`. */
export const apiKeyCaller = (
	principal: {
		readonly user: { readonly id: string };
		readonly apiKey: BearerApiKey;
	},
	resourceScopes: readonly string[],
): BearerCaller => {
	const { apiKey } = principal;
	return {
		kind: 'api-key',
		id: apiKey.id,
		name: apiKey.name,
		userId: principal.user.id,
		scopes: [...(apiKey.scopes ?? resourceScopes)],
		authorizationDetails: [],
		bound:
			apiKey.bound === null
				? null
				: { type: apiKey.bound.type, id: apiKey.bound.id },
	};
};

export const oauthCaller = (principal: OAuthPrincipal): BearerCaller => ({
	kind: 'oauth',
	id: principal.grantId,
	name: principal.clientName ?? principal.clientId,
	userId: principal.userId,
	scopes: [...principal.scopes],
	authorizationDetails: structuredClone([...principal.authorizationDetails]),
	bound: principal.bound,
	...(principal.actor === undefined ? {} : { actor: principal.actor }),
	...(principal.subjectType === 'client'
		? { subjectType: 'client' as const }
		: {}),
});
