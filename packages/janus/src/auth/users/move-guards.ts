import {
	EmailChangeNeedsProofError,
	PhoneChangeNeedsProofError,
} from '../../errors/janus-error';
import type { ResolvedType } from '../config';
import type { Context } from '../context';
import type { UserRecord } from '../port/types';

/**
 * Refuses an `update` that moves the e-mail of a user who holds a second
 * factor (active or waiting) or at least one passkey, before anything is
 * written. The new address is unproved, and the first proof of an e-mail drops
 * what stands on the account: `changeEmail` proves the new address first and
 * keeps both.
 *
 * A user who had no e-mail has nothing to move with `changeEmail`: the
 * message then says to remove the factor and the passkeys first. Only called
 * for a new e-mail that is set: clearing it is allowed.
 *
 * Called from the write's own callback, after the record is read and right
 * before the version-checked write, so the factor is the one the write
 * replaces and the passkeys are listed at the latest moment the core can.
 */
export async function assertCanMoveEmail(
	context: Context,
	type: ResolvedType,
	record: UserRecord,
	hadEmail: boolean,
	where: string,
): Promise<void> {
	const what = await heldCredential(context, record);
	if (what === null) return;
	throw new EmailChangeNeedsProofError(
		hadEmail
			? `${where}: the user holds a ${what} — moving the e-mail with update would leave the new address unproved and the first proof would drop it; use changeEmail, which proves the new address`
			: `${where}: the user holds a ${what} and has no e-mail — setting one with update would leave it unproved and the first proof would drop it; remove the second factor and the passkeys first`,
		{ userId: record.id, userType: type.name },
	);
}

/**
 * Refuses an `update` that sets or moves the phone number of a user who
 * holds a second factor (active or waiting) or a passkey, before anything is
 * written: the new number is unproved, and its first proof would drop them.
 * Clearing the number is allowed. The phone's counterpart of
 * {@link assertCanMoveEmail}, called from the same place.
 */
export async function assertCanMovePhone(
	context: Context,
	type: ResolvedType,
	record: UserRecord,
	where: string,
): Promise<void> {
	const what = await heldCredential(context, record);
	if (what === null) return;
	throw new PhoneChangeNeedsProofError(
		`${where}: the user holds a ${what} — setting or moving the phone number with update would leave it unproved and its first proof would drop it; use changePhone, which proves the new number and keeps both`,
		{ userId: record.id, userType: type.name },
	);
}

/** What a first proof would drop that the user holds: a second factor, a passkey, or nothing. */
async function heldCredential(
	context: Context,
	record: UserRecord,
): Promise<'second factor' | 'passkey' | null> {
	if (record.secondFactor !== null) return 'second factor';
	const passkeys = await context.store.passkeys?.listUserPasskeys(record.id);
	return (passkeys?.length ?? 0) > 0 ? 'passkey' : null;
}
