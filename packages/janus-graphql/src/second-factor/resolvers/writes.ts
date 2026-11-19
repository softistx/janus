/** The four writes of the factor: enroll, activate, regenerate the recovery codes, disable. */

import { SecondFactorError } from '@softistx/janus';
import { janusGraphQLError, rethrown } from '../../errors';
import { sendNoStore } from '../../renewal';
import { requestOf } from '../../surface/request';
import type { SecondFactorResolvers } from '../types';
import { type DepsSource, writer } from './deps';
import { stepUpOf } from './step-up';

type Mutations = SecondFactorResolvers['Mutation'];

/** `enrollSecondFactor`: the secret and the URI to show as a QR code; never cached. */
export function enrollSecondFactor(
	source: DepsSource,
): Mutations['enrollSecondFactor'] {
	return async (_, __, ctx) => {
		const deps = await source(ctx);
		const user = await writer(deps, 'enroll', ctx);
		sendNoStore(requestOf(ctx, 'secondFactorResolvers'));
		const { secret, uri } = await deps.api.secondFactor
			.enroll(user)
			.then(undefined, rethrown);
		return { secret, uri };
	};
}

/** `activateSecondFactor`: the first code; answers the ten recovery codes, never cached. */
export function activateSecondFactor(
	source: DepsSource,
): Mutations['activateSecondFactor'] {
	return async (_, { code }, ctx) => {
		const deps = await source(ctx);
		const user = await writer(deps, 'activate', ctx);
		sendNoStore(requestOf(ctx, 'secondFactorResolvers'));
		const { recoveryCodes } = await deps.api.secondFactor
			.activate(user, code)
			.then(undefined, rethrown);
		return { recoveryCodes: [...recoveryCodes] };
	};
}

/** `regenerateRecoveryCodes`: ten new codes on a current code of the app, never cached. */
export function regenerateRecoveryCodes(
	source: DepsSource,
): Mutations['regenerateRecoveryCodes'] {
	return async (_, { code }, ctx) => {
		const deps = await source(ctx);
		const user = await writer(deps, 'regenerateRecoveryCodes', ctx);
		sendNoStore(requestOf(ctx, 'secondFactorResolvers'));
		const { recoveryCodes } = await deps.api.secondFactor
			.regenerateRecoveryCodes(user, code)
			.then(undefined, rethrown);
		return { recoveryCodes: [...recoveryCodes] };
	};
}

const notEnrolled = () =>
	janusGraphQLError(
		new SecondFactorError(
			'SECOND_FACTOR_NOT_ENROLLED',
			'disableSecondFactor: the user has no active second factor',
		),
	);

/**
 * `disableSecondFactor`: a current code of the app, checked by a step-up of
 * the request's session (five attempts per challenge, counted with the
 * recovery-code tries), then the factor is removed. A user with no active
 * factor is refused before any step-up is issued.
 */
export function disableSecondFactor(
	source: DepsSource,
): Mutations['disableSecondFactor'] {
	return async (_, { code }, ctx) => {
		const deps = await source(ctx);
		const user = await writer(deps, 'disable', ctx);
		if (user.hasSecondFactor !== true) throw notEnrolled();
		const stepUp = stepUpOf(deps.api, 'disableSecondFactor');
		const issued = await stepUp.request(user).then(undefined, rethrown);
		if (issued.via !== 'secondFactor') throw notEnrolled();
		await stepUp
			.confirm(requestOf(ctx, 'secondFactorResolvers'), issued.challenge, code)
			.then(undefined, rethrown);
		await deps.api.secondFactor.disable(user).then(undefined, rethrown);
		return true;
	};
}
