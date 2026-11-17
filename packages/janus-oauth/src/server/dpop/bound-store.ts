/** A store that drops `jkt` would hand out bound tokens that are not bound (RFC 9449 §6). */

import type { ServerContext } from '../options';
import type { MintedTokens } from '../tokens';

/**
 * After a bound access token is stored, reads it back: a store that returned
 * it without `jkt` would later accept the token as a bearer token, so the
 * wiring fault is a `TypeError`, never a silent downgrade.
 */
export async function assertBoundStored(
	ctx: ServerContext,
	pair: MintedTokens['pair'],
): Promise<void> {
	const { accessToken, refreshToken } = pair;
	if (accessToken.jkt !== undefined) {
		const stored = await ctx.store.findAccessToken(accessToken.tokenHash);
		if (stored?.jkt !== accessToken.jkt) {
			throw new TypeError(
				`createOAuthServer: the store (${storeName(ctx)}) dropped the jkt of a DPoP-bound access token: its insertAccessToken and findAccessToken must keep the record's jkt field`,
			);
		}
	}
	if (refreshToken !== null && refreshToken.jkt !== undefined) {
		const stored = await ctx.store.findRefreshToken(refreshToken.tokenHash);
		if (stored?.jkt !== refreshToken.jkt) {
			throw new TypeError(
				`createOAuthServer: the store (${storeName(ctx)}) dropped the jkt of a DPoP-bound refresh token: its insertRefreshToken and findRefreshToken must keep the record's jkt field`,
			);
		}
	}
}

export const storeName = (ctx: ServerContext): string =>
	ctx.store.constructor.name === 'Object'
		? 'OAuthStore'
		: ctx.store.constructor.name;
