/** The party that acts in a token exchange: the `actor_token`, or the exchanging client itself (RFC 8693 §2.1, `act` of §4.1). */

import type { OAuthTokenActor } from '../../store/types';
import { resolveAccessToken } from '../access';
import { fail } from '../errors';
import type { ServerContext } from '../options';
import type { OAuthParams } from '../params';
import { checkBoundHolder, readPair } from './token-pair';

/**
 * The actor of an exchange asked for by `clientId`. With no `actor_token`
 * the client acts for itself: `{ sub: clientId, clientId }`. With one, it
 * must be a live access token issued to that same client (another client's
 * token is `invalid_grant`), and its user becomes `sub` while `clientId`
 * stays the exchanging client. A DPoP-bound actor token needs a proof of its
 * key (`proofJkt`).
 */
export async function resolveActor(
	ctx: ServerContext,
	params: OAuthParams,
	clientId: string,
	proofJkt?: string,
): Promise<OAuthTokenActor> {
	const pair = readPair(params, 'actor');
	if (pair === null) return { sub: clientId, clientId };
	const found = await resolveAccessToken(ctx, pair.token);
	if (found === null) {
		throw fail('invalid_grant')(
			'the actor token is unknown, expired or revoked',
		);
	}
	if (found.token.clientId !== clientId) {
		throw fail('invalid_grant')(
			'the actor token was not issued to the exchanging client',
		);
	}
	if (found.token.actor !== undefined) {
		throw fail('invalid_grant')(
			'the actor token is already delegated: it cannot act again',
		);
	}
	if (found.token.clientId !== found.grant.clientId) {
		throw fail('invalid_grant')(
			'the actor token was itself exchanged: it cannot act',
		);
	}
	checkBoundHolder(found.token.jkt, proofJkt, 'actor');
	return { sub: found.token.userId, clientId };
}
