import type { PgDatabase } from '@softistx/drizzle/pg';
import type { SessionRecord, SessionStore } from '@softistx/janus';
import { and, eq, gt, isNull, lt, lte, ne, sql } from 'drizzle-orm';
import { run } from '../translate';
import { deleteAndCount } from './count-deleted';
import type { IdentityTables } from './identity-tables';
import { stamp, toSession } from './records';

export function sessionStore(
	db: PgDatabase,
	tables: IdentityTables,
): SessionStore {
	const run$ = <T>(operation: string, body: () => Promise<T>) =>
		run('sessions', operation, body);

	return {
		insertSession: (record) =>
			run$('insertSession', async () => {
				// Idempotent under retry: a session with this id is already there.
				// A collision on the token hash is not a retry, and fails.
				await db
					.insert(tables.sessions)
					.values({
						...record,
						amr: record.amr === undefined ? null : [...record.amr],
					})
					.onConflictDoNothing({ target: tables.sessions.id });
			}),

		findSessionByTokenHash: (tokenHash) =>
			run$('findSessionByTokenHash', async () => {
				const [row] = await db
					.select()
					.from(tables.sessions)
					.where(eq(tables.sessions.tokenHash, tokenHash));
				return row === undefined ? null : toSession(row);
			}),

		extendSession: (id, expiresAt, lastUsedAt) =>
			run$('extendSession', async () => {
				// `revoked_at is null` in the condition: an extension racing a
				// revocation matches nothing, and never brings the session back.
				const [row] = await db
					.update(tables.sessions)
					.set(
						lastUsedAt === undefined
							? { expiresAt }
							: { expiresAt, lastUsedAt },
					)
					.where(
						and(eq(tables.sessions.id, id), isNull(tables.sessions.revokedAt)),
					)
					.returning();
				return row === undefined ? null : toSession(row);
			}),

		reauthenticateSession: (id, at, amr) =>
			run$('reauthenticateSession', () =>
				reauthenticateSession(db, tables, id, at, amr),
			),

		revokeSession: (id, at) =>
			run$('revokeSession', () => revokeSession(db, tables, id, at)),

		listUserSessions: (userId, now) =>
			run$('listUserSessions', async () => {
				// Served by `sessions_user_id`.
				const rows = await db
					.select()
					.from(tables.sessions)
					.where(
						and(
							eq(tables.sessions.userId, userId),
							isNull(tables.sessions.revokedAt),
							gt(tables.sessions.expiresAt, now),
						),
					);
				return rows.map(toSession);
			}),

		revokeUserSessions: (userId, at, except, issuedBefore) =>
			run$('revokeUserSessions', () =>
				revokeUserSessions(db, tables, userId, at, except, issuedBefore),
			),

		deleteUserSessions: (userId) =>
			run$('deleteUserSessions', async () => {
				const deleted = await db
					.delete(tables.sessions)
					.where(eq(tables.sessions.userId, userId))
					.returning({ id: tables.sessions.id });
				return deleted.length;
			}),

		deleteExpiredSessions: (before) =>
			run$('deleteExpiredSessions', async () => {
				return deleteAndCount(
					db,
					tables.sessions,
					lte(tables.sessions.expiresAt, before),
				);
			}),
	};
}

async function reauthenticateSession(
	db: PgDatabase,
	tables: IdentityTables,
	id: string,
	at: Date,
	amr?: readonly string[],
): Promise<SessionRecord | null> {
	// The same condition as an extension's: a confirmation racing a
	// revocation matches nothing.
	const [row] = await db
		.update(tables.sessions)
		// One UPDATE merges the proof: the stamp only rises and the methods
		// only grow, whatever the order of racing writers.
		.set({
			authenticatedAt: sql`greatest(${tables.sessions.authenticatedAt}, ${stamp(at)})`,
			...(amr === undefined
				? {}
				: {
						amr: sql`coalesce(${tables.sessions.amr}, '{}'::text[]) || array(
							select m.method
							from (
								select distinct on (u.method) u.method, u.ord
								from unnest(array[${sql.join(
									[...amr].map((method) => sql`${method}`),
									sql`, `,
								)}]::text[]) with ordinality as u(method, ord)
								order by u.method, u.ord
							) m
							where m.method <> all(coalesce(${tables.sessions.amr}, '{}'::text[]))
							order by m.ord
						)`,
					}),
		})
		.where(and(eq(tables.sessions.id, id), isNull(tables.sessions.revokedAt)))
		.returning();
	return row === undefined ? null : toSession(row);
}

async function revokeSession(
	db: PgDatabase,
	tables: IdentityTables,
	id: string,
	at: Date,
): Promise<boolean> {
	// `coalesce`, so a session already revoked keeps its first
	// `revokedAt` and still counts as matched.
	const matched = await db
		.update(tables.sessions)
		.set({
			revokedAt: sql`coalesce(${tables.sessions.revokedAt}, ${stamp(at)})`,
		})
		.where(eq(tables.sessions.id, id))
		.returning({ id: tables.sessions.id });
	return matched.length === 1;
}

async function revokeUserSessions(
	db: PgDatabase,
	tables: IdentityTables,
	userId: string,
	at: Date,
	except: string | undefined,
	issuedBefore: Date | undefined,
): Promise<number> {
	const standing = and(
		eq(tables.sessions.userId, userId),
		isNull(tables.sessions.revokedAt),
		issuedBefore === undefined
			? undefined
			: lt(tables.sessions.createdAt, issuedBefore),
	);
	const revoked = await db
		.update(tables.sessions)
		.set({ revokedAt: at })
		.where(
			except === undefined
				? standing
				: and(standing, ne(tables.sessions.id, except)),
		)
		.returning({ id: tables.sessions.id });
	return revoked.length;
}
