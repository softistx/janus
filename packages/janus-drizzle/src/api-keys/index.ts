import type { PgDatabase } from '@softistx/drizzle/pg';
import type {
	ApiKeyBoundMethods,
	ApiKeyExpiryNoticeMethods,
	ApiKeyStore,
	ApiKeyUpdateMethods,
	ApiKeyUserBoundMethods,
} from '@softistx/janus';
import { and, eq, isNull, lt, or } from 'drizzle-orm';
import { type DrizzleAdapterOptions, defineJanusTables } from '../tables';
import { run } from '../translate';
import {
	boundMethods,
	expiryNoticeMethods,
	updateMethods,
	userBoundMethods,
} from './capabilities';
import { listPage, toRecord, toRow } from './records';
import { revokeMethods } from './revoke';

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
 * `updateApiKey` is one `update … where` whose condition holds the
 * standing test and `replaced_by is null`, for every patch: of concurrent
 * rotations exactly one writes, and a replaced key takes no edit.
 *
 * It has every optional capability, `bound`, `userBound`, `expiryNotice` and `update`. `scopes` and
 * `bound` are stored as given, and absent on a key created without them.
 *
 * `deleteExpiredApiKeys` is implemented: PostgreSQL has no TTL, so
 * `auth.collectExpired()` is how lapsed keys leave the table.
 */
export function createDrizzleApiKeys(
	db: PgDatabase,
	options: DrizzleAdapterOptions<'apiKeys'> = {},
): ApiKeyStore &
	ApiKeyBoundMethods &
	ApiKeyUserBoundMethods &
	ApiKeyExpiryNoticeMethods &
	ApiKeyUpdateMethods {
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

		...revokeMethods(context),
		...boundMethods(context),
		...userBoundMethods(context),
		...expiryNoticeMethods(context),
		...updateMethods(context),
	};
}
