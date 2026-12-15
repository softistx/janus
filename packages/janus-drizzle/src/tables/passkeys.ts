import { sql } from 'drizzle-orm';
import { bigint, boolean, check, index, text } from 'drizzle-orm/pg-core';
import { at, key, type TableFactory } from './columns';

/**
 * **The uniqueness of a registered passkey** (rule 3): one row per
 * `credential_id`, whose primary key refuses a second holder. It is
 * `collate "C"`, so `Abc` and `abc` are two credentials, as the port asks.
 * `public_key` is plain `text`, written verbatim. `counter` is a `bigint`: a
 * signature counter is an unsigned 32-bit integer, which an `integer` column
 * cannot hold above 2^31 - 1. No foreign key to the user: deleting a user
 * deletes the user, and the core deletes the passkeys next.
 */
export function passkeysTable(table: TableFactory) {
	return table(
		'passkeys',
		{
			credentialId: key('credential_id').primaryKey(),
			userId: key('user_id').notNull(),
			/** The relying party id it was registered under; `null` means the instance's `passkeys.rpId`. */
			rpId: text('rp_id'),
			/** The WebAuthn user handle (base64url) it was created with; `null` means the one derived from `user_id`. */
			userHandle: text('user_handle'),
			/** The COSE public key, base64url, as the authenticator reported it. */
			publicKey: text('public_key').notNull(),
			counter: bigint('counter', { mode: 'number' }).notNull(),
			transports: text('transports').array().notNull(),
			aaguid: text('aaguid').notNull(),
			backupEligible: boolean('backup_eligible').notNull(),
			backedUp: boolean('backed_up').notNull(),
			name: text('name').notNull(),
			createdAt: at('created_at').notNull(),
			lastUsedAt: at('last_used_at'),
		},
		(t) => [
			check('passkeys_counter', sql`${t.counter} >= 0`),
			/** `listUserPasskeys`, `deleteUserPasskeys`. */
			index('passkeys_user_id').on(t.userId),
		],
	);
}
