import type { PgDatabase } from '@softistx/drizzle/pg';
import {
	type Id,
	type SocialLinkRecord,
	type SocialLinkStore,
	StoreFailure,
} from '@softistx/janus';
import { and, count, eq } from 'drizzle-orm';
import type { JanusTables } from '../tables';
import { run } from '../translate';
import { deleteAndCount } from './count-deleted';

type SocialLinksTable = JanusTables['socialLinks'];
type Row = SocialLinksTable['$inferSelect'];

// Rebuilt field by field: the row's `userId` is a plain string here.
function toRecord(row: Row): SocialLinkRecord {
	return {
		provider: row.provider,
		accountId: row.accountId,
		userId: row.userId as Id,
		email: row.email,
		createdAt: row.createdAt,
	};
}

/**
 * The optional `socialLinks` slot over one PostgreSQL database.
 *
 * `insertSocialLink` is one `insert … on conflict do nothing returning`: the
 * statement that wrote answers its own row, and one that lost to the pair's
 * holder writes nothing and reads the holder. A holder deleted between the
 * two statements is a vanished row: the insert is tried once more, and a
 * second miss is a failure — never an answer.
 */
export function socialLinkStore(
	db: PgDatabase,
	socialLinks: SocialLinksTable,
): SocialLinkStore {
	const run$ = <T>(operation: string, body: () => Promise<T>) =>
		run('socialLinks', operation, body);

	const held = async (provider: string, accountId: string) => {
		const [row] = await db
			.select()
			.from(socialLinks)
			.where(
				and(
					eq(socialLinks.provider, provider),
					eq(socialLinks.accountId, accountId),
				),
			);
		return row === undefined ? null : toRecord(row);
	};

	return {
		insertSocialLink: (record) =>
			run$('insertSocialLink', async () => {
				for (let attempt = 0; attempt < 2; attempt += 1) {
					const [written] = await db
						.insert(socialLinks)
						.values(record)
						.onConflictDoNothing()
						.returning();
					if (written !== undefined) return toRecord(written);

					const holder = await held(record.provider, record.accountId);
					if (holder !== null) return holder;
				}
				throw new StoreFailure(
					'socialLinks.insertSocialLink: the pair was held, then gone, twice',
					{ slot: 'socialLinks', operation: 'insertSocialLink' },
				);
			}),

		findSocialLink: (provider, accountId) =>
			run$('findSocialLink', () => held(provider, accountId)),

		listUserSocialLinks: (userId) =>
			run$('listUserSocialLinks', async () => {
				const rows = await db
					.select()
					.from(socialLinks)
					.where(eq(socialLinks.userId, userId));
				return rows.map(toRecord);
			}),

		countSocialLinks: (provider) =>
			run$('countSocialLinks', async () => {
				// The prefix of the primary key `(provider, account_id)`.
				const [row] = await db
					.select({ n: count() })
					.from(socialLinks)
					.where(eq(socialLinks.provider, provider));
				return row?.n ?? 0;
			}),

		deleteSocialLink: (userId, provider, accountId) =>
			run$('deleteSocialLink', async () => {
				// One conditional delete: the owner is in the predicate.
				const deleted = await deleteAndCount(
					db,
					socialLinks,
					and(
						eq(socialLinks.userId, userId),
						eq(socialLinks.provider, provider),
						eq(socialLinks.accountId, accountId),
					),
				);
				return deleted === 1;
			}),

		deleteUserSocialLinks: (userId) =>
			run$('deleteUserSocialLinks', () =>
				deleteAndCount(db, socialLinks, eq(socialLinks.userId, userId)),
			),
	};
}
