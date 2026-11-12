/** What disabling the TOTP does to the passkeys: a passkey only stands beside an active TOTP. */

import type { ResolvedType } from '../config';
import { type Context, getRecord, idOf } from '../context';
import { emit } from '../events';
import { isActive } from '../second-factor/factor';
import type { UserRef } from '../types';

/**
 * Deletes every passkey of a user whose TOTP was just removed, and emits one
 * `user.passkeyRemoved` per passkey it deleted — the list is read first, so
 * each event names the credential and the name it had. A no-op without
 * `passkeys` in the configuration, or without any passkey.
 */
export async function removeAllPasskeys(
	context: Context,
	user: { readonly id: string; readonly type: string },
	now: Date,
): Promise<void> {
	const store = context.store.passkeys;
	if (context.config.passkeys === null || store === undefined) return;
	const held = await store.listUserPasskeys(user.id);
	// One delete per listed passkey, so an event is sent for each one this
	// call really removed — and not for one a concurrent call got to first.
	for (const passkey of held) {
		if (await store.deletePasskey(user.id, passkey.credentialId)) {
			await emit(context, 'user.passkeyRemoved', user, now, {
				passkey: { credentialId: passkey.credentialId, name: passkey.name },
			});
		}
	}
	// The sweep: whatever a registration inserted since the list was read.
	// It sends no event (nothing names those passkeys); a registration that
	// lands after the TOTP went deletes its own passkey as it re-checks.
	await store.deleteUserPasskeys(user.id);
}

/**
 * Before a waiting factor is activated, deletes the passkeys a failed removal
 * (a first proof, a disable) left behind. Before the write, so an outage here
 * loses no recovery codes and sends no event, and only for a factor that is
 * waiting: no legitimate passkey can exist before a TOTP is active (a
 * registration needs an active factor), so whatever is there is not the
 * owner's. Not with `passkeys.firstFactor`, where a passkey needs no TOTP. An
 * active factor, or a user of another type, is refused by the write that
 * follows and loses nothing.
 */
export async function sweepWaitingFactorPasskeys(
	context: Context,
	type: ResolvedType,
	user: UserRef,
	where: string,
): Promise<void> {
	const settings = context.config.passkeys;
	if (settings === null || settings.firstFactor) return;
	const current = await getRecord(context, idOf(user), type.name, where);
	const waiting =
		current.secondFactor !== null && !isActive(current.secondFactor);
	if (waiting) await context.store.passkeys?.deleteUserPasskeys(current.id);
}
