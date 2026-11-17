/**
 * The one place a provider's failure is caught: the `try` holds the provider's
 * call alone — never a store — and the `catch` throws. A `JanusError` passes
 * through (`@softistx/janus-social` throws `PROVIDER_ERROR` with its own
 * `reason`, or `SOCIAL_STEP_UP_UNMET` for a fixed step-up it holds the ID
 * token to); anything else the provider threw is `PROVIDER_ERROR` with the
 * original as `cause`. `outage.scan.spec.ts` allows this file one `catch`.
 */

import { JanusError, SocialError } from '../../errors/janus-error';
import { isStorable } from '../../stores/storable';
import type { SocialIdentity } from '../config';

/** What a flow, once authenticated, adds to the failures of its provider. */
interface Flow {
	readonly returnTo: string | null;
}

/** Runs a provider's call, and turns what it throws into `PROVIDER_ERROR`. */
export async function callProvider<T>(
	call: () => Promise<T>,
	provider: string,
	where: string,
	flow?: Flow,
): Promise<T> {
	try {
		return await call();
	} catch (failure) {
		throw providerFailure(failure, provider, where, flow);
	}
}

/**
 * The error to throw for what a provider threw: a `JanusError` as it is —
 * except a `PROVIDER_ERROR` or a `SOCIAL_STEP_UP_UNMET`, rebuilt to carry the
 * flow's `returnTo` when the flow is authenticated — and anything else as
 * `PROVIDER_ERROR`.
 */
function providerFailure(
	failure: unknown,
	provider: string,
	where: string,
	flow: Flow | undefined,
): unknown {
	const after =
		flow === undefined ? {} : { returnTo: flow.returnTo, flowSpent: true };
	if (failure instanceof JanusError) {
		const code = failure.code;
		if (
			flow === undefined ||
			(code !== 'PROVIDER_ERROR' && code !== 'SOCIAL_STEP_UP_UNMET')
		) {
			return failure;
		}
		return new SocialError(code, failure.message, {
			provider,
			...(failure.reason === undefined ? {} : { reason: failure.reason }),
			...after,
			cause: failure,
		});
	}
	return new SocialError(
		'PROVIDER_ERROR',
		`${where}: the provider "${provider}" failed`,
		{ provider, reason: 'refused', ...after, cause: failure },
	);
}

/** The provider's answer, or `PROVIDER_ERROR` when it is not an identity this core can keep. */
export function checkIdentity(
	identity: unknown,
	provider: string,
	where: string,
	flow?: Flow,
): SocialIdentity {
	const found = identity as Partial<SocialIdentity> | null;
	const { accountId, email, emailVerified } = found ?? {};
	if (
		typeof accountId !== 'string' ||
		accountId === '' ||
		accountId.length > 512 ||
		!isStorable(accountId) ||
		(email !== null && (typeof email !== 'string' || !isStorable(email))) ||
		typeof emailVerified !== 'boolean' ||
		!evidenceFits(found as Partial<SocialIdentity>)
	) {
		throw new SocialError(
			'PROVIDER_ERROR',
			`${where}: the provider "${provider}" answered no usable identity — accountId, email and emailVerified are required, acr a string and authTime a valid Date when given`,
			{
				provider,
				reason: 'refused',
				...(flow === undefined
					? {}
					: { returnTo: flow.returnTo, flowSpent: true }),
			},
		);
	}
	return found as SocialIdentity;
}

/** Whether the step-up evidence a provider reported, when it reported any, is well formed. */
function evidenceFits({ acr, authTime }: Partial<SocialIdentity>): boolean {
	return (
		(acr === undefined ||
			(typeof acr === 'string' && acr.length <= 256 && isStorable(acr))) &&
		(authTime === undefined ||
			(authTime instanceof Date && !Number.isNaN(authTime.getTime())))
	);
}
