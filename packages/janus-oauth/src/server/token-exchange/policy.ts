/** Asking the application's policy whether an exchange may happen, and what it may hold. */

import type { OAuthTokenActor } from '../../store/types';
import type { ResolvedAccessToken } from '../access';
import { fail } from '../errors';
import type { OAuthTokenExchangePolicy, TokenExchangeContext } from './options';
import type { ExchangeTarget } from './target';

/** What the policy decided: delegation or impersonation, and the scopes the new token holds. */
export interface ExchangeDecision {
	readonly mode: OAuthTokenExchangePolicy['mode'];
	readonly scopes: readonly string[];
}

/**
 * Calls `tokenExchange.policy` with validated data only. A `null` answer is
 * `access_denied`; its `scopes` can only narrow (an empty result is
 * `invalid_scope`). A policy that answers something else is a `TypeError`:
 * the wiring is wrong, not the request.
 */
export async function decideExchange(
	exchange: TokenExchangeContext,
	input: {
		readonly clientId: string;
		readonly subject: ResolvedAccessToken;
		/** `null` when the request had no `actor_token`. */
		readonly actor: OAuthTokenActor | null;
		readonly target: ExchangeTarget;
	},
): Promise<ExchangeDecision> {
	const { subject, actor, target } = input;
	const answer = await exchange.policy({
		clientId: input.clientId,
		subject: {
			userId: subject.token.userId,
			clientId: subject.token.clientId,
			scopes: [...subject.scopes],
			resource: subject.token.resource,
		},
		actor:
			actor === null ? null : { userId: actor.sub, clientId: input.clientId },
		scopes: [...target.scopes],
		resource: target.resource,
	});
	if (answer === null) {
		throw fail('access_denied')(
			'the token exchange policy refused this exchange',
		);
	}
	if (
		typeof answer !== 'object' ||
		(answer.mode !== 'delegation' && answer.mode !== 'impersonation') ||
		(answer.scopes !== undefined &&
			(!Array.isArray(answer.scopes) ||
				answer.scopes.some((s) => typeof s !== 'string')))
	) {
		throw new TypeError(
			"tokenExchange.policy must answer { mode: 'delegation' | 'impersonation', scopes? } or null",
		);
	}
	const scopes =
		answer.scopes === undefined
			? target.scopes
			: target.scopes.filter((s) => answer.scopes?.includes(s));
	if (scopes.length === 0) {
		throw fail('invalid_scope')(
			'the policy allows none of the requested scopes',
		);
	}
	return { mode: answer.mode, scopes };
}
