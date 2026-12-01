/** The `tokenResponse` hook: one function, `id_token` for a grant that includes `openid`, except the token-exchange and client_credentials grants, which get none even with `openid`. */

import {
	CLIENT_CREDENTIALS_GRANT,
	type OAuthTokenResponseContext,
	type OAuthTokenResponseHook,
	type SigningKeyStore,
	TOKEN_EXCHANGE_GRANT,
} from '@softistx/janus-oauth';
import { releasedClaims, type ScopeClaimsOf } from '../claims/scopes';
import type { OidcClaims, OidcClaimsContext, OidcSubject } from '../types';
import { atHash } from './at-hash';
import { currentKey, signIdToken } from './sign';

/** Data only: what the hook reads, validated once at wiring. */
export interface IdTokenContext {
	readonly issuer: string;
	readonly keys: SigningKeyStore;
	/** `null`: the access token's `expires_in`. */
	readonly lifetimeMs: number | null;
	readonly includeClaims: boolean;
	readonly scopeClaims: ScopeClaimsOf;
	readonly claims: (
		user: OidcSubject,
		scopes: readonly string[],
		context: OidcClaimsContext,
	) => OidcClaims | Promise<OidcClaims>;
}

/** `auth_time`, `nonce`, `amr`, `acr` and `sid` as the record carries them; a refresh states no nonce. */
function authenticationClaims(
	c: OAuthTokenResponseContext,
): Record<string, unknown> {
	return {
		...(c.authTime === undefined
			? {}
			: { auth_time: Math.floor(c.authTime.getTime() / 1000) }),
		...(c.nonce === undefined || c.grantType === 'refresh_token'
			? {}
			: { nonce: c.nonce }),
		...(c.amr === undefined ? {} : { amr: [...c.amr] }),
		...(c.acr === undefined ? {} : { acr: c.acr }),
		...(c.sid === undefined ? {} : { sid: c.sid }),
	};
}

export function idTokenHook(ctx: IdTokenContext): OAuthTokenResponseHook {
	return async (c) => {
		if (c.issuer !== ctx.issuer) {
			throw new TypeError(
				`createOidcProvider: the provider was wired for another issuer than the OAuth server's; the id_token would carry the wrong iss`,
			);
		}
		// The exchanging client never saw the subject authenticate: an id_token
		// here would pass for a real sign-in, whatever the scopes carry over.
		if (c.grantType === TOKEN_EXCHANGE_GRANT) return undefined;
		// A client-only token has no end user: there is nobody to identify.
		if (c.grantType === CLIENT_CREDENTIALS_GRANT) return undefined;
		if (!c.scopes.includes('openid')) return undefined;
		const key = await currentKey(ctx.keys, c.issuedAt);
		const scopeClaims = ctx.includeClaims
			? releasedClaims(
					await ctx.claims({ id: c.user.id }, c.scopes, {
						issuer: ctx.issuer,
					}),
					c.scopes,
					await ctx.scopeClaims(ctx.issuer),
				)
			: {};
		const lifetimeMs = ctx.lifetimeMs ?? c.tokens.expiresIn * 1000;
		const idToken = await signIdToken(key, {
			iss: ctx.issuer,
			sub: c.user.id,
			aud: c.client.id,
			iat: c.issuedAt,
			exp: new Date(c.issuedAt.getTime() + lifetimeMs),
			extra: {
				...scopeClaims,
				...authenticationClaims(c),
				at_hash: await atHash(key.alg, c.tokens.accessToken),
			},
		});
		return { id_token: idToken };
	};
}
