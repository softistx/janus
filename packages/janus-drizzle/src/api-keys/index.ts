import type { PgDatabase } from '@softistx/drizzle/pg';
import type {
	ApiKeyBoundMethods,
	ApiKeyExpiryNoticeMethods,
	ApiKeyStore,
} from '@softistx/janus';
import { and, eq, isNull, lt, lte, or, sql } from 'drizzle-orm';
import { deleteAndCount } from '../stores/count-deleted';
import { stamp } from '../stores/records';
import { type DrizzleAdapterOptions, defineJanusTables } from '../tables';
import { run } from '../translate';
import { boundMethods, expiryNoticeMethods } from './capabilities';
import { listPage, toRecord, toRow } from './records';

/**
 * The `ApiKeyStore` of `@softistx/janus`' opt-in API key port, over one
 * PostgreSQL database through Drizzle.
 *
 * ```ts
 * // the schema file drizzle-kit reads exports `apiKeys` with the others
 * export const { apiKeys } = defineJanusTables();
 * const store = createDrizzleApiKeys(db, { tables: { apiKeys } });
 * ```
 *
 * Every write is one statement. `touchApiKey` is one `update … where` whose
 * condition holds the staleness test, so of concurrent calls on a stale key
 * exactly one matches. `revokeApiKey` keeps the first `revoked_at` with
 * `coalesce`, and `markApiKeyExpiryNotified` writes only `where
 * expiry_notified_at is null`.
 *
 * It has both optional capabilities, `bound` and `expiryNotice`. `scopes` and
 * `bound` are stored as given, and absent on a key created without them.
 *
 * `deleteExpiredApiKeys` is implemented: PostgreSQL has no TTL, so
 * `auth.collectExpired()` is how lapsed keys leave the table.
 */
export function createDrizzleApiKeys(
	db: PgDatabase,
	options: DrizzleAdapterOptions<'apiKeys'> = {},
): ApiKeyStore & ApiKeyBoundMethods & ApiKeyExpiryNoticeMethods {
	const { apiKeys: table } = options.tables ?? defineJanusTables();
	const context = { db, table };
	const run$ = <T>(operation: string, body: () => Promise<T>) =>
		run('apiKeys', operation, body);

	return {
		insertApiKey: (record) =>
			run$('insertApiKey', async () => {
				// Idempotent under retry: a key with this id is already there.
				await db
					.insert(table)
					.values(toRow(record))
					.onConflictDoNothing({ target: table.id });
			}),

		findApiKey: (id) =>
			run$('findApiKey', async () => {
				const [row] = await db.select().from(table).where(eq(table.id, id));
				return row === undefined ? null : toRecord(row);
			}),

		listUserApiKeys: (userId, { first, after }) =>
			run$('listUserApiKeys', () =>
				listPage(context, eq(table.userId, userId), first, after),
			),

		touchApiKey: (id, at, staleBefore) =>
			run$('touchApiKey', async () => {
				const written = await db
					.update(table)
					.set({ lastUsedAt: at })
					.where(
						and(
							eq(table.id, id),
							isNull(table.revokedAt),
							or(isNull(table.lastUsedAt), lt(table.lastUsedAt, staleBefore)),
						),
					)
					.returning({ id: table.id });
				return written.length === 1;
			}),

		revokeApiKey: (id, at) =>
			run$('revokeApiKey', async () => {
				// A key already revoked keeps its first `revoked_at` and still counts.
				const written = await db
					.update(table)
					.set({ revokedAt: sql`coalesce(${table.revokedAt}, ${stamp(at)})` })
					.where(eq(table.id, id))
					.returning({ id: table.id });
				return written.length === 1;
			}),

		revokeUserApiKeys: (userId, at) =>
			run$('revokeUserApiKeys', async () => {
				const revoked = await db
					.update(table)
					.set({ revokedAt: at })
					.where(and(eq(table.userId, userId), isNull(table.revokedAt)))
					.returning({ id: table.id });
				return revoked.length;
			}),

		deleteUserApiKeys: (userId) =>
			run$('deleteUserApiKeys', () =>
				deleteAndCount(db, table, eq(table.userId, userId)),
			),

		deleteExpiredApiKeys: (before) =>
			run$('deleteExpiredApiKeys', () =>
				deleteAndCount(db, table, lte(table.expiresAt, before)),
			),

		...boundMethods(context),
		...expiryNoticeMethods(context),
	};
}
