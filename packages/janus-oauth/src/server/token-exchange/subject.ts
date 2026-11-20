/** The `subject_token` of a token exchange: whose authority the exchange acts on (RFC 8693 §2.1). */

import { type ResolvedAccessToken, resolveAccessToken } from '../access';
import { subjectTypeOf } from '../client-subject';
import { fail } from '../errors';
import type { ServerContext } from '../options';
import type { OAuthParams } from '../params';
import { checkBoundHolder, readPair } from './token-pair';

/**
 * The live access token that stands behind `subject_token`, with its grant.
 * Only this server's access tokens (`subject_token_type` is the access-token
 * URN): a missing or other type is `invalid_request`, an unknown, lapsed or
 * revoked token `invalid_grant`. A token that already carries an actor is
 * refused (no chains), as is a client-only token (`client_credentials`: no user to act for) and one that was itself exchanged (issued to a client other
 * than its grant's), and a DPoP-bound one only with a proof of its key
 * (`proofJkt`, already verified by the endpoint).
 */
export async function resolveSubject(
	ctx: ServerContext,
	params: OAuthParams,
	proofJkt?: string,
): Promise<ResolvedAccessToken> {
	const pair = readPair(params, 'subject');
	if (pair === null) {
		throw fail('invalid_request')('subject_token is required');
	}
	const found = await resolveAccessToken(ctx, pair.token);
	if (found === null) {
		throw fail('invalid_grant')(
			'the subject token is unknown, expired or revoked',
		);
	}
	if (subjectTypeOf(found.token) === 'client') {
		throw fail('invalid_grant')(
			'the subject token belongs to a client, not a user: it cannot be exchanged',
		);
	}
	if (found.token.actor !== undefined) {
		throw fail('invalid_grant')(
			'the subject token is already delegated: it cannot be exchanged again',
		);
	}
	if (found.token.clientId !== found.grant.clientId) {
		throw fail('invalid_grant')(
			'the subject token was itself exchanged: it cannot be exchanged again',
		);
	}
	checkBoundHolder(found.token.jkt, proofJkt, 'subject');
	return found;
}
