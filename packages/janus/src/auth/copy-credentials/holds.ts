/**
 * Whether the target can still hold what the run wrote: the checks the plan
 * made, asked again of a fresh read after a write. Pure, so that a change of
 * mind of the target is a `CopyCredentialsRefusal` and never one of the
 * registration errors (no `catch` is allowed around a store call here).
 */

import type { ResolvedType } from '../config';
import type { UserRecord } from '../port/types';
import { emailProved, isActive, phoneProved } from '../second-factor/factor';
import { CopyCredentialsRefusal } from './refusal';

/** The proof the plan asks of both sides: an e-mail and a phone number, when the type has them. */
export const proved = (type: ResolvedType, record: UserRecord): boolean =>
	emailProved(type, record) && phoneProved(type, record);

/**
 * The refusal a fresh read of the target earns, or `null`. `passkeys` is
 * `false` for a check that holds no passkey (the links), or the instance's
 * `firstFactor` for one that does.
 */
export function blocked(
	after: UserRecord | null,
	type: ResolvedType,
	where: string,
	passkeys: { readonly firstFactor: boolean } | false,
): CopyCredentialsRefusal | null {
	const refuse = (
		reason: ConstructorParameters<typeof CopyCredentialsRefusal>[0],
		message: string,
	) => new CopyCredentialsRefusal(reason, `${where}: ${message}`, true);
	if (after === null)
		return refuse('target-missing', 'the target user was removed meanwhile');
	if (!after.active)
		return refuse('target-disabled', 'the target user was disabled meanwhile');
	if (!proved(type, after)) {
		return refuse(
			'target-unproved',
			'the target user e-mail or phone number is no longer proved',
		);
	}
	if (
		passkeys !== false &&
		!passkeys.firstFactor &&
		!isActive(after.secondFactor)
	) {
		return refuse(
			'passkey-needs-second-factor',
			'the target user lost its active second factor meanwhile',
		);
	}
	return null;
}
