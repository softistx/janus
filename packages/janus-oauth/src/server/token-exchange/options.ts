/** The token exchange options (RFC 8693), checked once at wiring time. */

import type { OAuthAuthorizationDetail } from '../authorization-details/types';
import type { OAuthServerOptions } from '../options';

/** Who a token exchange acts for: the user behind the subject token and what that token holds. */
export interface OAuthTokenExchangeSubject {
	/** The user's id. */
	readonly userId: string;
	/** The client the subject token was issued to. */
	readonly clientId: string;
	/** The scopes the subject token holds now. */
	readonly scopes: readonly string[];
	/** The authorization details (RFC 9396) the subject token holds now; `[]` for none. */
	readonly authorizationDetails: readonly OAuthAuthorizationDetail[];
	/** The resource the subject token is for. */
	readonly resource: string;
}

/** The party that acts, when the request carries an `actor_token`. */
export interface OAuthTokenExchangeActor {
	/** The user behind the actor token; absent when the token has none. */
	readonly userId?: string;
	/** The client the actor token was issued to. */
	readonly clientId: string;
}

/** What the `tokenExchange.policy` hook is given: data only, every value already validated. */
export interface OAuthTokenExchangeContext {
	/** The authenticated client that asks for the exchange. */
	readonly clientId: string;
	readonly subject: OAuthTokenExchangeSubject;
	/** The actor, or `null` for a request with no `actor_token`. */
	readonly actor: OAuthTokenExchangeActor | null;
	/** The scopes the request asks for (the subject token's when it names none). */
	readonly scopes: readonly string[];
	/** The resource the request asks for (the subject token's when it names none). */
	readonly resource: string;
	/**
	 * The authorization details the new token inherits unless the policy narrows
	 * them: the subject's when `resource` is the subject's own, else `[]`.
	 */
	readonly authorizationDetails: readonly OAuthAuthorizationDetail[];
}

/** What the policy allows. `scopes` and `authorizationDetails` can only narrow. */
export interface OAuthTokenExchangePolicy {
	/** `'delegation'` mints a token carrying `act`; `'impersonation'` mints one that does not. */
	readonly mode: 'delegation' | 'impersonation';
	/** The most the minted token may hold; absent keeps the request's scopes. */
	readonly scopes?: readonly string[];
	/**
	 * The details the minted token may hold, each one of the context's
	 * `authorizationDetails` (compared canonically); `[]` drops them all and
	 * absent keeps them. A detail the context did not hold is a `TypeError`.
	 */
	readonly authorizationDetails?: readonly OAuthAuthorizationDetail[];
}

/** `createOAuthServer({ tokenExchange })`: turns on the token exchange grant. */
export interface OAuthTokenExchangeOptions {
	/**
	 * Decides each exchange. Answer a policy to allow it, or `null` to refuse it
	 * with `access_denied`. Required: a server with no policy has no exchange.
	 */
	policy(
		context: OAuthTokenExchangeContext,
	): OAuthTokenExchangePolicy | null | Promise<OAuthTokenExchangePolicy | null>;
}

/** What the exchange flow reads from the server context. */
export interface TokenExchangeContext {
	readonly policy: OAuthTokenExchangeOptions['policy'];
}

/** The token exchange settings, `false` when `tokenExchange` is unset; a `TypeError` for a bad one. */
export function resolveTokenExchange(
	options: Pick<OAuthServerOptions, 'tokenExchange'>,
): TokenExchangeContext | false {
	const exchange = options.tokenExchange;
	if (exchange === undefined) return false;
	if (
		typeof exchange !== 'object' ||
		exchange === null ||
		typeof exchange.policy !== 'function'
	) {
		throw new TypeError(
			'createOAuthServer: tokenExchange.policy must be a function',
		);
	}
	return { policy: exchange.policy };
}
