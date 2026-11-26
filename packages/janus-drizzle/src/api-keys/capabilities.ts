import type {
	ApiKeyBoundMethods,
	ApiKeyExpiryNoticeMethods,
	ApiKeyUpdateMethods,
	ApiKeyUserBoundMethods,
	Id,
} from '@softistx/janus';
import { and, eq, gt, isNull, lte } from 'drizzle-orm';
import { run } from '../translate';
import { type ApiKeysContext, listPage, toRecord } from './records';

/** The `bound` capability: an object's keys through the partial `api_keys_bound` index. */
export function boundMethods(context: ApiKeysContext): ApiKeyBoundMethods {
	const { db, table } = context;
	const run$ = <T>(operation: string, body: () => Promise<T>) =>
		run('apiKeys', operation, body);

	return {
		listBoundApiKeys: (bound, { first, after }) =>
			run$('listBoundApiKeys', () =>
				listPage(
					context,
					and(eq(table.boundType, bound.type), eq(table.boundId, bound.id)),
					first,
					after,
				),
			),

		revokeBoundApiKeys: (userId: Id, bound, at) =>
			run$('revokeBoundApiKeys', async () => {
				const revoked = await db
					.update(table)
					.set({ revokedAt: at })
					.where(
						and(
							eq(table.boundType, bound.type),
							eq(table.boundId, bound.id),
							eq(table.userId, userId),
							isNull(table.revokedAt),
						),
					)
					.returning({ id: table.id });
				return revoked.length;
			}),
	};
}

/** The `userBound` capability: one user's keys of one object, or the unbound ones, through the `api_keys_user_id` index. */
export function userBoundMethods(
	context: ApiKeysContext,
): ApiKeyUserBoundMethods {
	const { table } = context;

	return {
		listUserBoundApiKeys: (userId, bound, { first, after }) =>
			run('apiKeys', 'listUserBoundApiKeys', () =>
				listPage(
					context,
					and(
						eq(table.userId, userId),
						bound === null
							? isNull(table.boundType)
							: and(
									eq(table.boundType, bound.type),
									eq(table.boundId, bound.id),
								),
					),
					first,
					after,
				),
			),
	};
}

/** The `expiryNotice` capability: `expiry_notified_at` is null until set. */
export function expiryNoticeMethods(
	context: ApiKeysContext,
): ApiKeyExpiryNoticeMethods {
	const { db, table } = context;
	const run$ = <T>(operation: string, body: () => Promise<T>) =>
		run('apiKeys', operation, body);

	return {
		listExpiringApiKeys: ({ now, before, first, after }) =>
			run$('listExpiringApiKeys', () =>
				listPage(
					context,
					and(
						isNull(table.revokedAt),
						isNull(table.expiryNotifiedAt),
						gt(table.expiresAt, now),
						lte(table.expiresAt, before),
					),
					first,
					after,
				),
			),

		markApiKeyExpiryNotified: (id, at) =>
			run$('markApiKeyExpiryNotified', async () => {
				const written = await db
					.update(table)
					.set({ expiryNotifiedAt: at })
					.where(and(eq(table.id, id), isNull(table.expiryNotifiedAt)))
					.returning({ id: table.id });
				return written.length === 1;
			}),
	};
}

/**
 * The `update` capability: one `update … where` whose condition holds the
 * standing test (`revoked_at is null`) and, when the patch replaces the key,
 * `replaced_by is null` — so of concurrent rotations exactly one matches, and
 * a refused patch writes nothing.
 */
export function updateMethods(context: ApiKeysContext): ApiKeyUpdateMethods {
	const { db, table } = context;

	return {
		updateApiKey: (id, patch) =>
			run('apiKeys', 'updateApiKey', async () => {
				const set = {
					...(patch.name === undefined ? {} : { name: patch.name }),
					...(patch.scopes === undefined ? {} : { scopes: [...patch.scopes] }),
					...(patch.details === undefined
						? {}
						: { details: structuredClone(patch.details) }),
					...(patch.expiresAt === undefined
						? {}
						: { expiresAt: patch.expiresAt }),
					...(patch.replacedBy === undefined
						? {}
						: { replacedBy: patch.replacedBy }),
					...(patch.expiryNotifiedAt === undefined
						? {}
						: { expiryNotifiedAt: patch.expiryNotifiedAt }),
				};
				const where = and(
					eq(table.id, id),
					isNull(table.revokedAt),
					// Replaced once, and an edit cannot land on a replaced key.
					isNull(table.replacedBy),
				);
				if (Object.keys(set).length === 0) {
					const [row] = await db.select().from(table).where(where);
					return row === undefined ? null : toRecord(row);
				}
				const [row] = await db.update(table).set(set).where(where).returning();
				return row === undefined ? null : toRecord(row);
			}),
	};
}
