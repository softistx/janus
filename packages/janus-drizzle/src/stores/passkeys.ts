import type { PgDatabase } from '@softistx/drizzle/pg';
import {
	type Id,
	type PasskeyRecord,
	type PasskeyStore,
	StoreFailure,
} from '@softistx/janus';
import { and, eq } from 'drizzle-orm';
import type { JanusTables } from '../tables';
import { run } from '../translate';
import { deleteAndCount } from './count-deleted';

type PasskeysTable = JanusTables['passkeys'];
type Row = PasskeysTable['$inferSelect'];

// Rebuilt field by field: the row's `userId` is a plain string here.
function toRecord(row: Row): PasskeyRecord {
	return {
		credentialId: row.credentialId,
		userId: row.userId as Id,
		...(row.rpId === null ? {} : { rpId: row.rpId }),
		...(row.userHandle === null ? {} : { userHandle: row.userHandle }),
		publicKey: row.publicKey,
		counter: row.counter,
		transports: [...row.transports],
		aaguid: row.aaguid,
		backupEligible: row.backupEligible,
		backedUp: row.backedUp,
		name: row.name,
		createdAt: row.createdAt,
		lastUsedAt: row.lastUsedAt,
	};
}

/** The row that holds `credentialId`, or `null`. */
async function held(
	db: PgDatabase,
	passkeys: PasskeysTable,
	credentialId: string,
): Promise<PasskeyRecord | null> {
	const [row] = await db
		.select()
		.from(passkeys)
		.where(eq(passkeys.credentialId, credentialId));
	return row === undefined ? null : toRecord(row);
}

/**
 * Inserts the record, or answers the credential's holder. A holder deleted
 * between the two statements is tried once more; a second miss throws.
 */
async function insertIfAbsent(
	db: PgDatabase,
	passkeys: PasskeysTable,
	record: PasskeyRecord,
): Promise<PasskeyRecord> {
	for (let attempt = 0; attempt < 2; attempt += 1) {
		const [written] = await db
			.insert(passkeys)
			.values({ ...record, transports: [...record.transports] })
			.onConflictDoNothing()
			.returning();
		if (written !== undefined) return toRecord(written);

		const holder = await held(db, passkeys, record.credentialId);
		if (holder !== null) return holder;
	}
	throw new StoreFailure(
		'passkeys.insertPasskey: the credential was held, then gone, twice',
		{ slot: 'passkeys', operation: 'insertPasskey' },
	);
}

/**
 * The optional `passkeys` slot over one PostgreSQL database.
 *
 * `insertPasskey` is one `insert … on conflict do nothing returning`: the
 * statement that wrote answers its own row, and one that lost to the
 * credential's holder writes nothing and reads the holder. A holder deleted
 * between the two statements is a vanished row: the insert is tried once
 * more, and a second miss is a failure — never an answer.
 *
 * `recordPasskeyUse`, `renamePasskey` and `deletePasskey` are each one
 * statement whose predicate holds the condition (the owner, and for a use the
 * counter), so two uses that read the same counter cannot both match. The
 * credential id is `collate "C"`: compared byte for byte.
 */
export function passkeyStore(
	db: PgDatabase,
	passkeys: PasskeysTable,
): PasskeyStore {
	const run$ = <T>(operation: string, body: () => Promise<T>) =>
		run('passkeys', operation, body);

	return {
		insertPasskey: (record) =>
			run$('insertPasskey', () => insertIfAbsent(db, passkeys, record)),

		findPasskey: (credentialId) =>
			run$('findPasskey', () => held(db, passkeys, credentialId)),

		listUserPasskeys: (userId) =>
			run$('listUserPasskeys', async () => {
				const rows = await db
					.select()
					.from(passkeys)
					.where(eq(passkeys.userId, userId));
				return rows.map(toRecord);
			}),

		recordPasskeyUse: (userId, credentialId, use, ifCounter) =>
			run$('recordPasskeyUse', async () => {
				// The owner and the counter are in the predicate: of two uses that
				// read the same counter, exactly one matches.
				const [row] = await db
					.update(passkeys)
					.set({
						counter: use.counter,
						backedUp: use.backedUp,
						lastUsedAt: use.lastUsedAt,
					})
					.where(
						and(
							eq(passkeys.credentialId, credentialId),
							eq(passkeys.userId, userId),
							eq(passkeys.counter, ifCounter),
						),
					)
					.returning();
				return row === undefined ? null : toRecord(row);
			}),

		renamePasskey: (userId, credentialId, name) =>
			run$('renamePasskey', async () => {
				const rows = await db
					.update(passkeys)
					.set({ name })
					.where(
						and(
							eq(passkeys.credentialId, credentialId),
							eq(passkeys.userId, userId),
						),
					)
					.returning({ credentialId: passkeys.credentialId });
				return rows.length === 1;
			}),

		deletePasskey: (userId, credentialId) =>
			run$('deletePasskey', async () => {
				// One conditional delete: the owner is in the predicate.
				const deleted = await deleteAndCount(
					db,
					passkeys,
					and(
						eq(passkeys.credentialId, credentialId),
						eq(passkeys.userId, userId),
					),
				);
				return deleted === 1;
			}),

		deleteUserPasskeys: (userId) =>
			run$('deleteUserPasskeys', () =>
				deleteAndCount(db, passkeys, eq(passkeys.userId, userId)),
			),
	};
}
