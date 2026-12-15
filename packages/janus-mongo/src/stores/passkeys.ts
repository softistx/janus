import type { Id, PasskeyRecord, PasskeyStore } from '@softistx/janus';
import { StoreFailure } from '@softistx/janus';
import {
	type DocumentOf,
	getCollection,
	type TypedCollection,
} from '@softistx/mongo';
import type { Db } from 'mongodb';
import { partitionedPasskeys, passkeys } from '../collections';
import { type Partition, where } from '../partition';
import { run, settle } from '../translate';

type PasskeyDocument = DocumentOf<typeof passkeys>;
type Passkeys = TypedCollection<typeof passkeys>;

// Rebuilt field by field, never spread: a spread would hand the core `_id`
// and the `id` getter `@softistx/mongo` adds.
function toRecord(document: PasskeyDocument): PasskeyRecord {
	return {
		credentialId: document.credentialId,
		userId: document.userId as Id,
		...(document.rpId == null ? {} : { rpId: document.rpId }),
		...(document.userHandle == null ? {} : { userHandle: document.userHandle }),
		publicKey: document.publicKey,
		counter: document.counter,
		transports: [...document.transports],
		aaguid: document.aaguid,
		backupEligible: document.backupEligible,
		backedUp: document.backedUp,
		name: document.name,
		createdAt: document.createdAt,
		lastUsedAt: document.lastUsedAt,
	};
}

/** The document that holds `credentialId`, or `null`. */
async function held(
	collection: Passkeys,
	partition: Partition,
	credentialId: string,
): Promise<PasskeyRecord | null> {
	const found = await collection.raw.findOne({
		credentialId,
		...where(partition),
	});
	return found === null ? null : toRecord(found as PasskeyDocument);
}

/**
 * Writes the record only if its credential is absent, then reads the holder
 * back: its absence is a failure, never an answer.
 */
async function insertIfAbsent(
	collection: Passkeys,
	partition: Partition,
	record: PasskeyRecord,
): Promise<PasskeyRecord> {
	// The filter pins the partition and the credential, so the upsert's insert carries both.
	await settle(
		collection.raw.updateOne(
			{ credentialId: record.credentialId, ...where(partition) },
			{
				$setOnInsert: {
					userId: record.userId,
					// Written only when the record names them: absent stays absent.
					...(record.rpId === undefined ? {} : { rpId: record.rpId }),
					...(record.userHandle === undefined
						? {}
						: { userHandle: record.userHandle }),
					publicKey: record.publicKey,
					counter: record.counter,
					transports: [...record.transports],
					aaguid: record.aaguid,
					backupEligible: record.backupEligible,
					backedUp: record.backedUp,
					name: record.name,
					createdAt: record.createdAt,
					lastUsedAt: record.lastUsedAt,
				},
			},
			{ upsert: true },
		),
	);

	const stored = await held(collection, partition, record.credentialId);
	if (stored !== null) return stored;
	// The write landed or lost a race to a row, so the row is there.
	throw new StoreFailure(
		'passkeys.insertPasskey: the passkey was written and cannot be read back',
		{ slot: 'passkeys', operation: 'insertPasskey' },
	);
}

/**
 * The optional `passkeys` slot over one MongoDB database.
 *
 * `insertPasskey` is one **upsert on the unique `credentialId`** with
 * `$setOnInsert`: the write happens only if the credential is absent. Two
 * upserts racing on an absent credential can both miss, and the loser is
 * refused by the unique index (`E11000`); it then reads the holder, which is
 * what the port asks it to answer. A read follows, never precedes, the write.
 *
 * `recordPasskeyUse`, `renamePasskey` and `deletePasskey` are each one driver
 * call whose filter holds the condition (the owner, and for a use the counter),
 * so concurrent uses that read the same counter cannot both match. The
 * `credentialId` is compared byte for byte: no collation.
 */
export function passkeyStore(
	db: Db,
	partition: Partition = null,
): PasskeyStore {
	const collection = getCollection(
		db,
		partition === null
			? passkeys
			: (partitionedPasskeys as unknown as typeof passkeys),
	);
	const run$ = <T>(operation: string, body: () => Promise<T>) =>
		run('passkeys', operation, body);

	return {
		insertPasskey: (record) =>
			run$('insertPasskey', () =>
				insertIfAbsent(collection, partition, record),
			),

		findPasskey: (credentialId) =>
			run$('findPasskey', () => held(collection, partition, credentialId)),

		listUserPasskeys: (userId) =>
			run$('listUserPasskeys', async () => {
				const found = await collection.raw
					.find({ userId, ...where(partition) })
					.toArray();
				return found.map((document) => toRecord(document as PasskeyDocument));
			}),

		recordPasskeyUse: (userId, credentialId, use, ifCounter) =>
			run$('recordPasskeyUse', async () => {
				// The owner and the counter are in the filter: of two uses that read
				// the same counter, exactly one matches.
				const written = await collection.raw.findOneAndUpdate(
					{ credentialId, userId, ...where(partition), counter: ifCounter },
					{
						$set: {
							counter: use.counter,
							backedUp: use.backedUp,
							lastUsedAt: use.lastUsedAt,
						},
					},
					{ returnDocument: 'after' },
				);
				return written === null ? null : toRecord(written as PasskeyDocument);
			}),

		renamePasskey: (userId, credentialId, name) =>
			run$('renamePasskey', async () => {
				const result = await collection.raw.updateOne(
					{ credentialId, userId, ...where(partition) },
					{ $set: { name } },
				);
				return result.matchedCount === 1;
			}),

		deletePasskey: (userId, credentialId) =>
			run$('deletePasskey', async () => {
				// One conditional delete: the owner is in the filter.
				const result = await collection.raw.deleteOne({
					credentialId,
					userId,
					...where(partition),
				});
				return result.deletedCount === 1;
			}),

		deleteUserPasskeys: (userId) =>
			run$('deleteUserPasskeys', async () => {
				const result = await collection.raw.deleteMany({
					userId,
					...where(partition),
				});
				return result.deletedCount;
			}),
	};
}
