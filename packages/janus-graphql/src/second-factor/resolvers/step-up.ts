/** `requestStepUp` and `confirmStepUp`, and the guard on a user type that has no step-up. */

import { rethrown } from '../../errors';
import { sendNoStore } from '../../renewal';
import { requestOf } from '../../surface/request';
import type { SecondFactorResolvers, SecondFactorTypeApi } from '../types';
import { type DepsSource, sessionOrDeny } from './deps';

type Mutations = SecondFactorResolvers['Mutation'];

/** The step-up surface, or a `TypeError`: `stepUp` exists on a user type with an e-mail only. */
export function stepUpOf(
	api: SecondFactorTypeApi,
	caller: string,
): NonNullable<SecondFactorTypeApi['stepUp']> {
	if (api.stepUp === undefined) {
		throw new TypeError(
			`secondFactorResolvers(): ${caller} needs a step-up — a user type with an e-mail has \`stepUp\``,
		);
	}
	return api.stepUp;
}

/**
 * `requestStepUp`: the app's code for a user with a factor, else an e-mailed
 * one through `sendStepUpCode`. Only a session asks: an API key cannot cancel
 * its owner's step-ups.
 */
export function requestStepUp(source: DepsSource): Mutations['requestStepUp'] {
	return async (_, __, ctx) => {
		const deps = await source(ctx);
		const { user } = await sessionOrDeny(deps, ctx);
		const stepUp = stepUpOf(deps.api, 'requestStepUp');
		const { sendStepUpCode } = deps.options;
		// Refused before issuing: an issue cancels the user's live step-up and counts a mail.
		if (user.hasSecondFactor !== true && sendStepUpCode === undefined) {
			throw new TypeError(
				'secondFactorResolvers(): a step-up by e-mail needs `sendStepUpCode` — give it, or require a second factor of every user',
			);
		}
		const issued = await stepUp.request(user).then(undefined, rethrown);
		if (issued.via === 'email') await sendStepUpCode?.(issued, ctx);
		// The challenge is single-use: no cache keeps it.
		sendNoStore(requestOf(ctx, 'secondFactorResolvers'));
		return {
			via: issued.via,
			challenge: issued.challenge,
			expiresAt: issued.expiresAt.toISOString(),
		};
	};
}

/** `confirmStepUp`: the code; the request's session is stamped, and answered with its end. */
export function confirmStepUp(source: DepsSource): Mutations['confirmStepUp'] {
	return async (_, { challenge, code }, ctx) => {
		const deps = await source(ctx);
		await sessionOrDeny(deps, ctx);
		const session = await stepUpOf(deps.api, 'confirmStepUp')
			.confirm(requestOf(ctx, 'secondFactorResolvers'), challenge, code)
			.then(undefined, rethrown);
		const at = session.authenticatedAt;
		return {
			confirmedAt: at.toISOString(),
			confirmedUntil:
				deps.freshMs === undefined
					? null
					: new Date(at.getTime() + deps.freshMs).toISOString(),
		};
	};
}
