/** `Query.secondFactor` and `Query.sessionConfirmedUntil`, also the fields of your `Viewer`. */

import { rethrown } from '../../errors';
import type { SecondFactorResolvers } from '../types';
import type { DepsSource } from './deps';

type Queries = SecondFactorResolvers['Query'];

/** `secondFactor`: whether the factor is active, and the recovery codes left. */
export function status(source: DepsSource): Queries['secondFactor'] {
	return async (_, __, ctx) => {
		const { api, userOf } = await source(ctx);
		const user = await userOf(ctx);
		if (user.hasSecondFactor !== true) {
			return { enabled: false, recoveryCodesLeft: null };
		}
		const left = await api.secondFactor
			.recoveryCodesLeft(user)
			.then(undefined, rethrown);
		return { enabled: true, recoveryCodesLeft: left };
	};
}

/** `sessionConfirmedUntil`: the session's last proof plus `freshWithin`; null without either. */
export function sessionConfirmedUntil(
	source: DepsSource,
): Queries['sessionConfirmedUntil'] {
	return async (_, __, ctx) => {
		const { session, freshMs } = await source(ctx);
		if (freshMs === undefined) return null;
		const current = await session(ctx);
		if (current === null) return null;
		return new Date(
			current.session.authenticatedAt.getTime() + freshMs,
		).toISOString();
	};
}
