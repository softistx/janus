import { type PgDatabase, withTransaction } from '@softistx/drizzle/pg';
import type { UserPatch, UserRecord, UserStore } from '@softistx/janus';
import { NotFoundError, StoreConflict, searchPattern } from '@softistx/janus';
import { and, asc, count, eq, gt, inArray, sql } from 'drizzle-orm';
import { run } from '../translate';
import type { IdentityTables } from './identity-tables';
import { claimLogins } from './logins';
import { keepsPhoneProof, toUser, toUserRow, toUserSet } from './records';

export function userStore(db: PgDatabase, tables: IdentityTables): UserStore {
	const run$ = <T>(operation: string, body: () => Promise<T>) =>
		run('users', operation, body);

	return {
		...(keepsPhoneProof(tables) ? { phoneProof: true as const } : {}),
		insertUser: (record) =>
			run$('insertUser', () => insertUser(db, tables, record)),

		findUser: (id) => run$('findUser', () => findUser(db, tables, id)),

		// One statement, whatever the number of ids: the core sends at most
		// 100, distinct, and puts the answer back in its caller's order.
		findUsers: (ids) =>
			run$('findUsers', async () => {
				const found = await db
					.select()
					.from(tables.users)
					.where(inArray(tables.users.id, [...ids]));
				return found.map(toUser);
			}),

		findUserByLogin: (type, login) =>
			run$('findUserByLogin', async () => {
				const [row] = await db
					.select({ user: tables.users })
					.from(tables.logins)
					.innerJoin(tables.users, eq(tables.users.id, tables.logins.userId))
					.where(
						and(eq(tables.logins.type, type), eq(tables.logins.login, login)),
					);
				return row === undefined ? null : toUser(row.user);
			}),

		listUsers: ({ type, loginPrefix, namePrefix, search, after, limit }) =>
			run$('listUsers', async () => {
				// One more than the page, to know whether another follows.
				const found = await db
					.select()
					.from(tables.users)
					.where(
						and(
							eq(tables.users.type, type),
							after === null ? undefined : gt(tables.users.id, after),
							holdsLoginStartingWith(tables, type, loginPrefix),
							nameStartingWith(tables, namePrefix),
							containingWords(tables, type, search),
						),
					)
					.orderBy(asc(tables.users.id))
					.limit(limit + 1);
				const items = found.slice(0, limit).map(toUser);
				const last = items.at(-1);
				return {
					items,
					nextCursor:
						found.length > limit && last !== undefined ? last.id : null,
				};
			}),

		countUsers: ({ type, loginPrefix, namePrefix, search }) =>
			run$('countUsers', async () => {
				const [row] = await db
					.select({ count: count() })
					.from(tables.users)
					.where(
						and(
							eq(tables.users.type, type),
							holdsLoginStartingWith(tables, type, loginPrefix),
							nameStartingWith(tables, namePrefix),
							containingWords(tables, type, search),
						),
					);
				return row?.count ?? 0;
			}),

		updateUser: (id, patch, ifVersion) =>
			run$('updateUser', () =>
				withTransaction(db, (tx) =>
					updateUser(tx, tables, id, patch, ifVersion),
				),
			),

		deleteUser: (id) =>
			run$('deleteUser', async () => {
				// The logins go with it: their foreign key cascades.
				const deleted = await db
					.delete(tables.users)
					.where(eq(tables.users.id, id))
					.returning({ id: tables.users.id });
				return deleted.length === 1;
			}),
	};
}

async function findUser(
	db: PgDatabase,
	tables: IdentityTables,
	id: string,
): Promise<UserRecord | null> {
	const [row] = await db
		.select()
		.from(tables.users)
		.where(eq(tables.users.id, id));
	return row === undefined ? null : toUser(row);
}

async function insertUser(
	db: PgDatabase,
	tables: IdentityTables,
	record: UserRecord,
): Promise<UserRecord> {
	const inserted = await withTransaction(db, async (tx) => {
		const [row] = await tx
			.insert(tables.users)
			.values(toUserRow(record, keepsPhoneProof(tables)))
			.onConflictDoNothing({ target: tables.users.id })
			.returning();
		if (row === undefined) return null;
		await claimLogins(tx, tables, 'insertUser', record, record.logins);
		return toUser(row);
	});
	if (inserted !== null) return inserted;

	// A retry whose first attempt landed: the user with this id is
	// there, and is the answer — logins included, which are theirs.
	const stored = await findUser(db, tables, record.id);
	if (stored !== null) return stored;
	// Deleted between the two statements: a retry of nothing.
	throw new NotFoundError('insertUser: the user was deleted meanwhile', {
		userId: record.id,
		operation: 'insertUser',
	});
}

async function updateUser(
	tx: PgDatabase,
	tables: IdentityTables,
	id: string,
	patch: UserPatch,
	ifVersion: number,
): Promise<UserRecord> {
	const [row] = await tx
		.update(tables.users)
		.set({
			...toUserSet(patch, keepsPhoneProof(tables)),
			version: sql`${tables.users.version} + 1`,
		})
		.where(and(eq(tables.users.id, id), eq(tables.users.version, ifVersion)))
		.returning();

	if (row === undefined) {
		// The write matched nothing, which alone cannot tell an unknown
		// id from a moved version: read again, and say which.
		const [stored] = await tx
			.select({ version: tables.users.version })
			.from(tables.users)
			.where(eq(tables.users.id, id));
		if (stored === undefined) {
			throw new NotFoundError('updateUser: no user has this id', {
				userId: id,
				operation: 'updateUser',
			});
		}
		throw new StoreConflict(
			'version',
			`updateUser: expected version ${ifVersion}, found ${stored.version}`,
			{
				userId: id,
				expectedVersion: ifVersion,
				actualVersion: stored.version,
				operation: 'updateUser',
			},
		);
	}

	if (patch.logins !== undefined) {
		await tx.delete(tables.logins).where(eq(tables.logins.userId, id));
		await claimLogins(tx, tables, 'updateUser', row, patch.logins);
	}
	return toUser(row);
}

/**
 * Keeps the users holding a login that starts with the prefix, or every user
 * when there is none. The `logins` table's primary key, `(type, login)`, is
 * `collate "C"`, so `like 'prefix%'` is a range scan of that index, compared
 * byte for byte. The prefix is escaped (with `!`): `%`, `_` and `!` match
 * themselves.
 */
function holdsLoginStartingWith(
	tables: IdentityTables,
	type: string,
	prefix: string | undefined,
) {
	if (prefix === undefined) return undefined;
	const pattern = `${prefix.replace(/[!%_]/g, '!$&')}%`;
	return sql`exists (select 1 from ${tables.logins} where ${tables.logins.userId} = ${tables.users.id} and ${tables.logins.type} = ${type} and ${tables.logins.login} like ${pattern} escape '!')`;
}

/**
 * Keeps the users whose `name_key` starts with the prefix, or every user when
 * there is none. The column is `collate "C"` and indexed with the type, so
 * `like 'prefix%'` is a range scan, compared byte for byte. The prefix is
 * escaped (with `!`): `%`, `_` and `!` match themselves. A row with no name
 * key is `null`, which no `like` keeps.
 */
function nameStartingWith(tables: IdentityTables, prefix: string | undefined) {
	if (prefix === undefined) return undefined;
	const pattern = `${prefix.replace(/[!%_]/g, '!$&')}%`;
	return sql`${tables.users.nameKey} like ${pattern} escape '!'`;
}

/**
 * Keeps the users where every word occurs anywhere inside a login or the
 * `name_key`, or every user when there is none. A scan of the type's rows, not
 * an index range. `~` is a case-sensitive regular expression, which suits the
 * lowercase logins and name keys; {@link searchPattern} makes the folded word
 * match the accented spellings and escapes what a pattern would read.
 */
function containingWords(
	tables: IdentityTables,
	type: string,
	words: readonly string[] | undefined,
) {
	if (words === undefined) return undefined;
	return and(
		...words.map((word) => {
			const pattern = searchPattern(word);
			return sql`(${tables.users.nameKey} ~ ${pattern} or exists (select 1 from ${tables.logins} where ${tables.logins.userId} = ${tables.users.id} and ${tables.logins.type} = ${type} and ${tables.logins.login} ~ ${pattern}))`;
		}),
	);
}
