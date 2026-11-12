import type { UserPatch, UserRecord, UserStore } from '@softistx/janus';
import { NotFoundError, StoreConflict } from '@softistx/janus';
import { getCollection, type TypedCollection } from '@softistx/mongo';
import type { Db } from 'mongodb';
import { partitionedUsers, users } from '../collections';
import { decode, encode, keyOf, type Partition, where } from '../partition';
import { refuseDuplicate, run, settle } from '../translate';
import { toUser, toUserDocument, toUserSet } from './records';

type Users = TypedCollection<typeof users>;

export function userStore(db: Db, partition: Partition = null): UserStore {
	// The partitioned definition is the default one plus `partition`: one document type serves both.
	const collection = getCollection(
		db,
		partition === null ? users : (partitionedUsers as unknown as typeof users),
	);
	const run$ = <T>(operation: string, body: () => Promise<T>) =>
		run('users', operation, body);

	return {
		insertUser: (record) =>
			run$('insertUser', () => insertUser(collection, partition, record)),

		findUser: (id) =>
			run$('findUser', () => findUser(collection, partition, id)),

		// One query, whatever the number of ids: the core sends at most 100,
		// distinct, and puts the answer back in its caller's order.
		findUsers: (ids) =>
			run$('findUsers', async () => {
				const found = await collection.findMany({
					filter: { _id: { $in: ids.map((id) => keyOf(partition, id)) } },
				});
				return found.map((document) => toUser(decode(partition, document)));
			}),

		findUserByLogin: (type, login) =>
			run$('findUserByLogin', async () => {
				const found = await collection.findFirst({
					type,
					logins: login,
					...where(partition),
				});
				return found === undefined ? null : toUser(decode(partition, found));
			}),

		listUsers: ({ type, after, limit }) =>
			run$('listUsers', async () => {
				// One more than the page, to know whether another follows.
				const found = await collection.findMany({
					filter:
						after === null
							? { type, ...where(partition) }
							: {
									type,
									...where(partition),
									_id: { $gt: keyOf(partition, after) },
								},
					sort: { _id: 1 },
					limit: limit + 1,
				});
				const items = found
					.slice(0, limit)
					.map((document) => toUser(decode(partition, document)));
				const last = items.at(-1);

				return {
					items,
					nextCursor:
						found.length > limit && last !== undefined ? last.id : null,
				};
			}),

		updateUser: (id, patch, ifVersion) =>
			run$('updateUser', () =>
				updateUser(collection, partition, id, patch, ifVersion),
			),

		deleteUser: (id) =>
			run$('deleteUser', async () => {
				const result = await collection.raw.deleteOne({
					_id: keyOf(partition, id),
				});
				return result.deletedCount === 1;
			}),
	};
}

async function findUser(
	collection: Users,
	partition: Partition,
	id: string,
): Promise<UserRecord | null> {
	const found = await collection.findById(keyOf(partition, id));
	return found === undefined ? null : toUser(decode(partition, found));
}

async function insertUser(
	collection: Users,
	partition: Partition,
	record: UserRecord,
): Promise<UserRecord> {
	const document = toUserDocument(record);
	const outcome = await settle(
		collection.raw.insertOne(encode(partition, document)),
	);
	if (!('duplicate' in outcome)) return toUser(document);

	// A retry whose first attempt landed: whichever index reported it,
	// the user with this id is there, and is the answer. That includes
	// their own logins, which are not taken by them.
	const stored = await findUser(collection, partition, record.id);
	if (stored !== null) return stored;
	throw refuseDuplicate('insertUser', outcome.duplicate);
}

async function updateUser(
	collection: Users,
	partition: Partition,
	id: string,
	patch: UserPatch,
	ifVersion: number,
): Promise<UserRecord> {
	const outcome = await settle(
		collection.raw.findOneAndUpdate(
			{ _id: keyOf(partition, id), version: ifVersion },
			{ $set: toUserSet(patch), $inc: { version: 1 } },
			{ returnDocument: 'after' },
		),
	);

	if ('duplicate' in outcome) {
		throw refuseDuplicate('updateUser', outcome.duplicate);
	}
	if (outcome.written !== null) {
		return toUser(decode(partition, outcome.written));
	}

	// The write matched nothing, which alone cannot tell an unknown id
	// from a moved version: read again, and say which.
	const stored = await findUser(collection, partition, id);
	if (stored === null) {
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
