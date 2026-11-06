/** What disabling the TOTP does to the passkeys: a passkey only stands beside an active TOTP. */

import type { Context } from '../context';
import { emit } from '../events';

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
