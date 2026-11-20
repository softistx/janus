/** Resolving a bearer access token to the record that stands behind it: shared by `authenticate` and `introspect`. */

import { looksLikeJwt, verifyAccessToken } from '../jwt/verify';
import { hashOAuthSecret } from '../secrets';
import type { OAuthAccessTokenRecord, OAuthGrantRecord } from '../store/types';
import type { OAuthAuthorizationDetail } from './authorization-details/types';
import { subjectTypeOf } from './client-subject';
import type { ServerContext } from './options';
import { standingDetails } from './standing';

export interface ResolvedAccessToken {
	readonly token: OAuthAccessTokenRecord;
	/** The standing grant the token was opened under, as read on this call. */
	readonly grant: OAuthGrantRecord;
	/** The scopes the grant still allows. */
	readonly scopes: readonly string[];
	/** The authorization details (RFC 9396) the grant still allows of those the token holds; `[]` for none. */
	readonly authorizationDetails: readonly OAuthAuthorizationDetail[];
	/** The `jti` of a JWT access token; `null` for an opaque one. */
	readonly jti: string | null;
}

/**
 * The live record of an access token, or `null` when it is unknown, lapsed,
 * revoked, its user is gone or deactivated, or its grant is revoked or allows
 * none of its scopes and none of its authorization details (either kind
 * keeps it live). A JWT access token (the server issues them) is verified
 * first, then looked up by its hash like an opaque one, so a revocation
 * always counts. **A store outage rejects.**
 */
export async function resolveAccessToken(
	ctx: ServerContext,
	secret: string,
): Promise<ResolvedAccessToken | null> {
	const now = ctx.clock.now();
	let jti: string | null = null;
	if (ctx.signingKeys !== null && looksLikeJwt(secret)) {
		const verified = await verifyAccessToken(
			ctx.signingKeys,
			ctx.issuer,
			secret,
			now,
		);
		if (verified === null) return null;
		jti = verified.jti;
	}
	const token = await ctx.store.findAccessToken(hashOAuthSecret(secret));
	if (token === null || token.revokedAt !== null || token.expiresAt <= now) {
		return null;
	}
	// A client-only token has no user to look up: its grant and its client stand for it.
	if (subjectTypeOf(token) === 'user') {
		const user = await ctx.auth.findUser(token.userId);
		if (user === null || !user.active) return null;
	}
	// A later, narrower consent shrinks the grant: a token never carries more than it allows.
	const grant = await ctx.store.findGrant(token.grantId);
	if (grant === null || grant.revokedAt !== null) return null;
	const scopes = token.scopes.filter((s) => grant.scopes.includes(s));
	const authorizationDetails = standingDetails(
		token.authorizationDetails ?? [],
		grant.authorizationDetails ?? [],
	);
	if (scopes.length === 0 && authorizationDetails.length === 0) return null;
	return { token, grant, scopes, authorizationDetails, jti };
}
