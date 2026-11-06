/** What disabling the TOTP does to the passkeys: a passkey only stands beside an active TOTP. */

import type { Context } from '../context';
import { emit } from '../events';

/**
 * Deletes every passkey of a user whose TOTP was just removed, and emits one
 * `user.passkeyRemoved` per passkey listed — the list is read first, so each
 * event names the credential and the name it had. A no-op without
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
	if (held.length === 0) return;
	await store.deleteUserPasskeys(user.id);
	for (const passkey of held) {
		await emit(context, 'user.passkeyRemoved', user, now, {
			passkey: { credentialId: passkey.credentialId, name: passkey.name },
		});
	}
}
