import { DataError, toDataError } from '@softistx/drizzle';
import type { PgDatabase } from '@softistx/drizzle/pg';
import {
	type Id,
	type InvitationPatch,
	type InvitationRecord,
	type InvitationStore,
	StoreConflict,
	StoreFailure,
} from '@softistx/janus';
import { and, asc, count, eq, gt, lte, sql } from 'drizzle-orm';
import { deleteAndCount } from '../stores/count-deleted';
import type { JanusTables } from '../tables';
import { INVITATIONS_PENDING_INDEX } from '../tables/invitations';
import { run } from '../translate';

type InvitationsTable = JanusTables['invitations'];
type Row = InvitationsTable['$inferSelect'];

// Rebuilt field by field: the row's user ids are plain strings here.
function toRecord(row: Row): InvitationRecord {
	return {
		id: row.id,
		scope: row.scope,
		email: row.email,
		name: row.name,
		role: row.role,
		locale: row.locale,
		codeHash: row.codeHash,
		invitedBy: row.invitedBy as Id,
		status: row.status,
		version: row.version,
		createdAt: row.createdAt,
		updatedAt: row.updatedAt,
		expiresAt: row.expiresAt,
		acceptedBy: row.acceptedBy as Id | null,
		acceptedAt: row.acceptedAt,
		revokedAt: row.revokedAt,
	};
}

/** The patch without its absent keys: a key set to `undefined` is absent, never an erasure. */
function definedOnly(patch: InvitationPatch): Partial<Row> {
	return Object.fromEntries(
		Object.entries(patch).filter(([, value]) => value !== undefined),
	) as Partial<Row>;
}

/** Whether the database refused a write on the pending index, by the constraint it names. */
function refusedByPendingIndex(error: unknown): boolean {
	const data = toDataError(error);
	return (
		data instanceof DataError &&
		data.sqlState === '23505' &&
		data.constraint === INVITATIONS_PENDING_INDEX
	);
}

/**
 * The `InvitationStore` of `@softistx/janus`' opt-in invitations port, over
 * one PostgreSQL database through Drizzle.
 *
 * ```ts
 * // the schema file drizzle-kit reads exports `invitations` with the others
 * export const { invitations } = defineJanusTables();
 * const store = createDrizzleInvitations(db, { tables: { invitations } });
 * ```
 *
 * Every write is one statement. `updateInvitation` is one `update … where id
 * and version returning`, so of concurrent claims on one version exactly one
 * matches. The rule "one pending invitation per scope and address" is a
 * partial unique index, not a read before a write.
 *
 * `deleteExpiredInvitations` is implemented: PostgreSQL has no TTL.
 */
export function createDrizzleInvitations(
	db: PgDatabase,
	options: { readonly tables?: Pick<JanusTables, 'invitations'> } = {},
): InvitationStore {
	const invitations = (options.tables ?? { invitations: undefined })
		.invitations as InvitationsTable | undefined;
	if (invitations === undefined) {
		throw new TypeError(
			'createDrizzleInvitations: pass { tables } with the `invitations` table your schema file exports',
		);
	}
	const run$ = <T>(operation: string, body: () => Promise<T>) =>
		run('invitations', operation, body);

	const byId = async (id: string) => {
		const [row] = await db
			.select()
			.from(invitations)
			.where(eq(invitations.id, id));
		return row;
	};

	return {
		insertInvitation: (record) =>
			run$('insertInvitation', async () => {
				const [written] = await db
					.insert(invitations)
					.values(record)
					.onConflictDoNothing()
					.returning({ id: invitations.id });
				if (written !== undefined) return true;

				// Idempotent under retry: an invitation with this id is already there.
				if ((await byId(record.id)) !== undefined) return true;
				// Otherwise a pending invitation holds the scope and address.
				if (record.status === 'pending') {
					const [holder] = await db
						.select({ id: invitations.id })
						.from(invitations)
						.where(
							and(
								eq(invitations.scope, record.scope),
								eq(invitations.email, record.email),
								eq(invitations.status, 'pending'),
							),
						);
					if (holder !== undefined) return false;
				}
				// A violation of the code hash's index, or a holder gone since: not an answer.
				throw new StoreFailure(
					'invitations.insertInvitation: the insert was refused and no holder was found',
					{ slot: 'invitations', operation: 'insertInvitation' },
				);
			}),

		findInvitation: (id) =>
			run$('findInvitation', async () => {
				const row = await byId(id);
				return row === undefined ? null : toRecord(row);
			}),

		findInvitationByCodeHash: (codeHash) =>
			run$('findInvitationByCodeHash', async () => {
				const [row] = await db
					.select()
					.from(invitations)
					.where(eq(invitations.codeHash, codeHash));
				return row === undefined ? null : toRecord(row);
			}),

		listScopeInvitations: (scope, { status, first, after }) =>
			run$('listScopeInvitations', async () => {
				// One more than the page, to know whether another follows.
				const rows = await db
					.select()
					.from(invitations)
					.where(
						and(
							eq(invitations.scope, scope),
							status === null ? undefined : eq(invitations.status, status),
							after === null ? undefined : gt(invitations.id, after),
						),
					)
					.orderBy(asc(invitations.id))
					.limit(first + 1);
				const items = rows.slice(0, first).map(toRecord);
				const last = items.at(-1);
				return {
					items,
					nextCursor:
						rows.length > first && last !== undefined ? last.id : null,
				};
			}),

		countPendingInvitations: (scope, now) =>
			run$('countPendingInvitations', async () => {
				const [row] = await db
					.select({ n: count() })
					.from(invitations)
					.where(
						and(
							eq(invitations.scope, scope),
							eq(invitations.status, 'pending'),
							gt(invitations.expiresAt, now),
						),
					);
				return row?.n ?? 0;
			}),

		updateInvitation: (id, ifVersion, patch) =>
			run$('updateInvitation', async () => {
				let written: Row | undefined;
				try {
					[written] = await db
						.update(invitations)
						.set({
							...definedOnly(patch),
							version: sql`${invitations.version} + 1`,
						})
						.where(
							and(eq(invitations.id, id), eq(invitations.version, ifVersion)),
						)
						.returning();
				} catch (error) {
					if (!refusedByPendingIndex(error)) throw error;
					throw new StoreConflict(
						'pending',
						'updateInvitation: another pending invitation holds this scope and address',
						{ operation: 'updateInvitation', cause: toDataError(error) },
					);
				}
				if (written !== undefined) return toRecord(written);

				// No match: the id is absent, or the version moved.
				const current = await byId(id);
				if (current === undefined) return null;
				throw new StoreConflict(
					'version',
					`updateInvitation: expected version ${ifVersion}, found ${current.version}`,
					{
						expectedVersion: ifVersion,
						actualVersion: current.version,
						operation: 'updateInvitation',
					},
				);
			}),

		deleteScopeInvitations: (scope) =>
			run$('deleteScopeInvitations', () =>
				deleteAndCount(db, invitations, eq(invitations.scope, scope)),
			),

		deleteExpiredInvitations: (before) =>
			run$('deleteExpiredInvitations', () =>
				deleteAndCount(db, invitations, lte(invitations.expiresAt, before)),
			),
	};
}
