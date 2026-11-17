/** Asking the application's policy whether an exchange may happen, and what it may hold. */

import type { OAuthTokenActor } from '../../store/types';
import type { ResolvedAccessToken } from '../access';
import { isDetailSubset } from '../authorization-details/canonical';
import { detailsWithin } from '../authorization-details/narrow';
import type { OAuthAuthorizationDetail } from '../authorization-details/types';
import { fail } from '../errors';
import type { OAuthTokenExchangePolicy, TokenExchangeContext } from './options';
import type { ExchangeTarget } from './target';

/** What the policy decided: delegation or impersonation, and the scopes and details the new token holds. */
export interface ExchangeDecision {
	readonly mode: OAuthTokenExchangePolicy['mode'];
	readonly scopes: readonly string[];
	readonly authorizationDetails: readonly OAuthAuthorizationDetail[];
}

/**
 * The details the new token holds: those of `held` that `answered` names, all
 * of `held` when it is absent. An answer naming a detail `held` does not have
 * (a widening, or a re-encoded one) is a `TypeError`.
 */
function narrowedDetails(
	held: readonly OAuthAuthorizationDetail[],
	answered: readonly OAuthAuthorizationDetail[] | undefined,
): readonly OAuthAuthorizationDetail[] {
	if (answered === undefined) return held;
	if (!isDetailSubset(answered, held)) {
		throw new TypeError(
			'tokenExchange.policy answered an authorization detail the exchange does not hold: it can only narrow',
		);
	}
	return detailsWithin(held, answered);
}

/**
 * Calls `tokenExchange.policy` with validated data only. A `null` answer is
 * `access_denied`; its `scopes` can only narrow (no scope and no detail
 * left is `invalid_scope`). A policy that answers something else is a `TypeError`:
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
			authorizationDetails: structuredClone([...subject.authorizationDetails]),
			resource: subject.token.resource,
		},
		actor:
			actor === null ? null : { userId: actor.sub, clientId: input.clientId },
		scopes: [...target.scopes],
		resource: target.resource,
		authorizationDetails: structuredClone([...target.authorizationDetails]),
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
			"tokenExchange.policy must answer { mode: 'delegation' | 'impersonation', scopes?, authorizationDetails? } or null",
		);
	}
	if (
		answer.authorizationDetails !== undefined &&
		(!Array.isArray(answer.authorizationDetails) ||
			answer.authorizationDetails.some(
				(d) => typeof d !== 'object' || d === null,
			))
	) {
		throw new TypeError(
			'tokenExchange.policy answered authorizationDetails that is not a list of objects',
		);
	}
	const authorizationDetails = narrowedDetails(
		target.authorizationDetails,
		answer.authorizationDetails,
	);
	const scopes =
		answer.scopes === undefined
			? target.scopes
			: target.scopes.filter((s) => answer.scopes?.includes(s));
	if (scopes.length === 0 && authorizationDetails.length === 0) {
		throw fail('invalid_scope')(
			'the policy left no scope and no authorization detail',
		);
	}
	return { mode: answer.mode, scopes, authorizationDetails };
}
