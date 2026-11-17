/** Token introspection (RFC 7662) of an access token. */

import { actClaim } from '../jwt/sign';
import { resolveAccessToken } from './access';
import type { OAuthAuthorizationDetail } from './authorization-details/types';
import { OAuthError } from './errors';
import type { ServerContext } from './options';
import { type OAuthParams, param } from './params';

/** The introspection answer (RFC 7662 §2.2): `{ active: false }` and nothing else for a token that is no good. */
export type OAuthIntrospection =
	| { readonly active: false }
	| {
			readonly active: true;
			/** Space-separated; what the grant still allows. */
			readonly scope: string;
			readonly client_id: string;
			/** `DPoP` for a token bound to a key (RFC 9449 §6.2), else `Bearer`. */
			readonly token_type: 'Bearer' | 'DPoP';
			/** Seconds since the epoch. */
			readonly exp: number;
			readonly iat: number;
			/** The user. */
			readonly sub: string;
			/** The resource. */
			readonly aud: string;
			readonly iss: string;
			/**
			 * Only when the token holds details that the grant still allows
			 * (RFC 9396 §9.2): never `[]`.
			 */
			readonly authorization_details?: readonly OAuthAuthorizationDetail[];
			/** Only for a JWT access token. */
			readonly jti?: string;
			/** Only for a DPoP-bound token (RFC 9449 §6.2): the key's thumbprint. */
			readonly cnf?: { readonly jkt: string };
			/** Only for a delegated token (RFC 8693 §4.1): the actor, read from the stored record. */
			readonly act?: { readonly sub: string; readonly client_id?: string };
	  };

export interface OAuthIntrospectOptions {
	/** Answer `active: false` for a token whose resource is not listed. */
	readonly resources?: readonly string[];
}

const seconds = (date: Date) => Math.floor(date.getTime() / 1000);

/**
 * Whether `params.token` is a live access token, and what it states. Opaque
 * and JWT access tokens alike; a refresh token, an unknown, lapsed or revoked
 * token is `{ active: false }`. The caller must have been authenticated by
 * the application first (the endpoint's `authorize` hook).
 */
export async function introspect(
	ctx: ServerContext,
	params: OAuthParams,
	options: OAuthIntrospectOptions = {},
): Promise<OAuthIntrospection> {
	const secret = param(
		params,
		'token',
		(d) => new OAuthError('invalid_request', d),
	);
	param(params, 'token_type_hint', (d) => new OAuthError('invalid_request', d));
	if (secret === undefined) {
		throw new OAuthError('invalid_request', 'token is required');
	}
	const found = await resolveAccessToken(ctx, secret);
	if (found === null) return { active: false };
	// RFC 7662 §4: a resource server learns nothing about tokens that are not for it.
	if (
		options.resources !== undefined &&
		!options.resources.includes(found.token.resource)
	) {
		return { active: false };
	}
	const { token } = found;
	const jkt = token.jkt ?? null;
	return {
		active: true,
		scope: found.scopes.join(' '),
		client_id: token.clientId,
		token_type: jkt === null ? 'Bearer' : 'DPoP',
		exp: seconds(token.expiresAt),
		iat: seconds(token.createdAt),
		sub: token.userId,
		aud: token.resource,
		iss: ctx.issuer,
		...(found.authorizationDetails.length === 0
			? {}
			: {
					authorization_details: structuredClone([
						...found.authorizationDetails,
					]),
				}),
		...(found.jti === null ? {} : { jti: found.jti }),
		...(jkt === null ? {} : { cnf: { jkt } }),
		...(token.actor === undefined ? {} : { act: actClaim(token.actor) }),
	};
}
