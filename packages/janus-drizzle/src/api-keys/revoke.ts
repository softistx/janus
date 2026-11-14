import type { ApiKeyStore } from '@softistx/janus';
import { and, eq, isNull, lte, sql } from 'drizzle-orm';
import { deleteAndCount } from '../stores/count-deleted';
import { stamp } from '../stores/records';
import { run } from '../translate';
import type { ApiKeysContext } from './records';

/** What ends a key: revoking it, and deleting a user's keys or the lapsed ones. */
export function revokeMethods(
	context: ApiKeysContext,
): Pick<
	ApiKeyStore,
	| 'revokeApiKey'
	| 'revokeUserApiKeys'
	| 'deleteUserApiKeys'
	| 'deleteExpiredApiKeys'
> {
	const { db, table } = context;
	const run$ = <T>(operation: string, body: () => Promise<T>) =>
		run('apiKeys', operation, body);

	return {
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
	};
}
