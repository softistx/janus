/** Token revocation (RFC 7009). */

import { hashOAuthSecret } from '../secrets';
import { authenticateClient, type OAuthClientCredentials } from './client-auth';
import { OAuthError } from './errors';
import { emitOAuthEvent } from './events';
import type { ServerContext } from './options';
import { type OAuthParams, param } from './params';

/**
 * Revokes the token `params.token` names, access or refresh; `token_type_hint`
 * is accepted and ignored, both kinds being looked up.
 *
 * The client must name itself: a public client with `client_id` in the body, a
 * `client_secret_basic` client with its secret in the Basic header (`credentials`,
 * else `invalid_client`). A bare token holder cannot revoke someone's grant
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
	credentials: OAuthClientCredentials | null = null,
): Promise<void> {
	const invalid = (description: string) =>
		new OAuthError('invalid_request', description);
	const token = param(params, 'token', invalid);
	param(params, 'token_type_hint', invalid);
	if (token === undefined) throw invalid('token is required');

	const client = await authenticateClient(ctx, params, credentials);
	const clientId = client?.id ?? param(params, 'client_id', invalid);
	const hash = hashOAuthSecret(token);
	const now = ctx.clock.now();
	const refresh = await ctx.store.findRefreshToken(hash);
	if (refresh !== null) {
		if (refresh.clientId !== clientId) return;
		await ctx.store.revokeGrant(refresh.grantId, now);
		await emitOAuthEvent(ctx, {
			type: 'oauth.grant.revoked',
			clientId: refresh.clientId,
			userId: refresh.userId,
			data: { grantId: refresh.grantId, reason: 'token' },
		});
		return;
	}
	const access = await ctx.store.findAccessToken(hash);
	if (access === null) return;
	if (access.clientId !== clientId) return;
	await ctx.store.revokeAccessToken(hash, now);
}
