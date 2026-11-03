/** Token revocation (RFC 7009). */

import { hashOAuthSecret } from '../secrets';
import { OAuthError } from './errors';
import type { ServerContext } from './options';
import { type OAuthParams, param } from './params';

/**
 * Revokes the token `params.token` names, access or refresh; `token_type_hint`
 * is accepted and ignored, both kinds being looked up.
 *
 * `client_id` is required: the clients here are public, so it is the only
 * proof of who asks, and a bare token holder cannot revoke someone's grant
 * without naming its client. A token issued to another client is left alone.
 *
 * An unknown, lapsed, already revoked or foreign token is a success all the
 * same (RFC 7009 §2.2): the answer tells nothing about which tokens exist.
 * A refresh token revokes its whole grant, and with it every access and
 * refresh token the grant opened (§2.1: "SHOULD also invalidate all access
 * tokens based on the same authorization grant"); an access token revokes
 * only itself.
 */
export async function revoke(
	ctx: ServerContext,
	params: OAuthParams,
): Promise<void> {
	const invalid = (description: string) =>
		new OAuthError('invalid_request', description);
	const token = param(params, 'token', invalid);
	const clientId = param(params, 'client_id', invalid);
	param(params, 'token_type_hint', invalid);
	if (token === undefined) throw invalid('token is required');
	if (clientId === undefined) throw invalid('client_id is required');

	const hash = hashOAuthSecret(token);
	const now = ctx.clock.now();
	const refresh = await ctx.store.findRefreshToken(hash);
	if (refresh !== null) {
		if (refresh.clientId !== clientId) return;
		await ctx.store.revokeGrant(refresh.grantId, now);
		return;
	}
	const access = await ctx.store.findAccessToken(hash);
	if (access === null) return;
	if (access.clientId !== clientId) return;
	await ctx.store.revokeAccessToken(hash, now);
}
