import { index, primaryKey, text } from 'drizzle-orm/pg-core';
import { at, key, type TableFactory } from './columns';

/**
 * **The uniqueness of a linked social account** (rule 3): one row per
 * `(provider, account_id)`, whose primary key refuses a second holder. Both
 * halves are `collate "C"`, so `Abc` and `abc` are two accounts, as the port
 * asks. No foreign key to the user: deleting a user deletes the user, and the
 * core deletes the links next — as it does for sessions.
 */
export function socialLinksTable(table: TableFactory) {
	return table(
		'social_links',
		{
			provider: key('provider').notNull(),
			accountId: key('account_id').notNull(),
			userId: key('user_id').notNull(),
			/** What the provider reported when the account was linked; `null` when it reported none. */
			email: text('email'),
			createdAt: at('created_at').notNull(),
		},
		(t) => [
			primaryKey({
				name: 'social_links_pkey',
				columns: [t.provider, t.accountId],
			}),
			/** `listUserSocialLinks`, `deleteUserSocialLinks`. */
			index('social_links_user_id').on(t.userId),
		],
	);
}
