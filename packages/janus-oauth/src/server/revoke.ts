/** Token revocation (RFC 7009). */

import { hashOAuthSecret } from '../secrets';
import { authenticateClient, type OAuthClientCredentials } from './client-auth';
import { OAuthError } from './errors';
import type { ServerContext } from './options';
import { type OAuthParams, param } from './params';
import { revokeRefreshChain } from './revoke-chain';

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
 * A refresh token revokes its **chain**: every access and refresh token born
 * of the same sign-in, spent ones and exchanged ones included (§2.1: "SHOULD
 * also invalidate all access tokens based on the same authorization grant",
 * read as the code that was exchanged). The user's other sign-ins to the same
 * client and resource keep their tokens. The grant goes too once it holds no
 * token and was not consented again since that sign-in; it goes whole for a
 * token without a `chainId` and with a store that has no `revokeTokenChain`.
 * An access token revokes only itself.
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
		return revokeRefreshChain(ctx, refresh, now);
	}
	const access = await ctx.store.findAccessToken(hash);
	if (access === null) return;
	if (access.clientId !== clientId) return;
	await ctx.store.revokeAccessToken(hash, now);
}
