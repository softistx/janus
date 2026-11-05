/**
 * The one place a provider's failure is caught: the `try` holds the provider's
 * call alone — never a store — and the `catch` throws. A `JanusError` passes
 * through (`@softistx/janus-social` throws `PROVIDER_ERROR` with its own
 * `reason`); anything else the provider threw is `PROVIDER_ERROR` with the
 * original as `cause`. `outage.scan.spec.ts` allows this file one `catch`.
 */

import { JanusError, SocialError } from '../../errors/janus-error';
import { isStorable } from '../../stores/storable';
import type { SocialIdentity } from '../config';

/** Runs a provider's call, and turns what it throws into `PROVIDER_ERROR`. */
export async function callProvider<T>(
	call: () => Promise<T>,
	provider: string,
	where: string,
): Promise<T> {
	try {
		return await call();
	} catch (failure) {
		if (failure instanceof JanusError) throw failure;
		throw new SocialError(
			'PROVIDER_ERROR',
			`${where}: the provider "${provider}" failed`,
			{ provider, reason: 'refused', cause: failure },
		);
	}
}

/** The provider's answer, or `PROVIDER_ERROR` when it is not an identity this core can keep. */
export function checkIdentity(
	identity: unknown,
	provider: string,
	where: string,
): SocialIdentity {
	const found = identity as Partial<SocialIdentity> | null;
	const { accountId, email, emailVerified } = found ?? {};
	if (
		typeof accountId !== 'string' ||
		accountId === '' ||
		accountId.length > 512 ||
		!isStorable(accountId) ||
		(email !== null && (typeof email !== 'string' || !isStorable(email))) ||
		typeof emailVerified !== 'boolean'
	) {
		throw new SocialError(
			'PROVIDER_ERROR',
			`${where}: the provider "${provider}" answered no usable identity — accountId, email and emailVerified are required`,
			{ provider, reason: 'refused' },
		);
	}
	return found as SocialIdentity;
}
