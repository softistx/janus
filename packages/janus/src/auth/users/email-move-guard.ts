import { EmailChangeNeedsProofError } from '../../errors/janus-error';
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
 * Called from the write's own callback, after the record is read and right
 * before the version-checked write, so the factor is the one the write
 * replaces and the passkeys are listed at the latest moment the core can.
 */
export async function assertCanMoveEmail(
	context: Context,
	type: ResolvedType,
	record: UserRecord,
	where: string,
): Promise<void> {
	const holdsFactor = record.secondFactor !== null;
	const holdsPasskey =
		!holdsFactor &&
		((await context.store.passkeys?.listUserPasskeys(record.id))?.length ?? 0) >
			0;
	if (!holdsFactor && !holdsPasskey) return;
	throw new EmailChangeNeedsProofError(
		`${where}: the user holds a ${holdsFactor ? 'second factor' : 'passkey'} — moving the e-mail with update would leave the new address unproved and the first proof would drop it; use changeEmail, which proves the new address`,
		{ userId: record.id, userType: type.name },
	);
}
