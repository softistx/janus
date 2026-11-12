/**
 * Spending a one-time token: once when it is redeemed, and once more when its
 * last attempt failed.
 */

import type { Id } from '../../ids/id';
import type { Context } from '../context';
import type { TokenKind, TokenRecord } from '../port/types';
import { hashSecret } from '../secrets';
import { type OneTimeNoun, refuseUnusable, unknownOneTime } from './refusals';

const warned = new WeakSet<object>();

/** Warns once per store that its `consumeToken` answered a token of another user. */
function warnIgnoredUserId(tokens: object): void {
	if (warned.has(tokens)) return;
	warned.add(tokens);
	process.emitWarning(
		'tokens.consumeToken answered a token of another user although a userId was given: the store ignores its fourth argument. The call was refused, but the token was spent. Put userId in the consumeToken condition and run describeJanusStores (tokens.consumeBound).',
		{ code: 'JANUS_TOKEN_STORE_IGNORES_USER_ID' },
	);
}

/**
 * Spends a token, and refuses it when this call did not: the store answers it
 * **as it was before**, so exactly one call ever reads `spentAt: null`. A
 * lapsed token is spent all the same, so it cannot be retried.
 *
 * With `userId`, the token must be that user's: another's is refused as
 * unknown and is not spent, the store checking it in the same write.
 */
export async function spendOneTime(
	context: Context,
	secret: string,
	kind: TokenKind,
	where: string,
	noun: OneTimeNoun,
	userId?: Id,
): Promise<TokenRecord> {
	const now = context.clock.now();
	const token = await context.store.tokens.consumeToken(
		hashSecret(secret),
		kind,
		now,
		userId,
	);
	// Fail closed: a store that ignored `userId` has answered another user's
	// token. It is refused as unknown, and the store is reported once.
	if (userId !== undefined && token !== null && token.userId !== userId) {
		warnIgnoredUserId(context.store.tokens);
		throw unknownOneTime(where, noun);
	}
	refuseUnusable(token, now, where, noun);
	return token;
}

/**
 * Spends a token whose last attempt failed. Its answer is not read: a racing
 * call that spent it first changes nothing for this one, which is refused
 * for its code either way.
 */
export async function burnOneTime(
	context: Context,
	secret: string,
	kind: TokenKind,
): Promise<void> {
	await context.store.tokens.consumeToken(
		hashSecret(secret),
		kind,
		context.clock.now(),
	);
}
