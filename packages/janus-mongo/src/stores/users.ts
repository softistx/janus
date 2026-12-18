import type { UserPatch, UserRecord, UserStore } from '@softistx/janus';
import { NotFoundError, StoreConflict, searchPattern } from '@softistx/janus';
import { getCollection, type TypedCollection } from '@softistx/mongo';
import type { Db } from 'mongodb';
import { partitionedUsers, users } from '../collections';
import { decode, encode, keyOf, type Partition, where } from '../partition';
import { refuseDuplicate, run, settle } from '../translate';
import { toUser, toUserDocument, toUserSet } from './records';

type Users = TypedCollection<typeof users>;
type LoginsFilter = Pick<NonNullable<Parameters<Users['count']>[0]>, 'logins'>;
type NameFilter = Pick<NonNullable<Parameters<Users['count']>[0]>, 'nameKey'>;

export function userStore(db: Db, partition: Partition = null): UserStore {
	// The partitioned definition is the default one plus `partition`: one document type serves both.
	const collection = getCollection(
		db,
		partition === null ? users : (partitionedUsers as unknown as typeof users),
	);
	const run$ = <T>(operation: string, body: () => Promise<T>) =>
		run('users', operation, body);

	return {
		phoneProof: true,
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

		listUsers: ({ type, loginPrefix, namePrefix, search, after, limit }) =>
			run$('listUsers', async () => {
				// One more than the page, to know whether another follows.
				const found = await collection.findMany({
					filter: {
						type,
						...where(partition),
						...loginsStartingWith(loginPrefix),
						...nameStartingWith(namePrefix),
						...containingWords(search),
						...(after === null
							? {}
							: { _id: { $gt: keyOf(partition, after) } }),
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

		countUsers: ({ type, loginPrefix, namePrefix, search }) =>
			run$('countUsers', () =>
				collection.count({
					type,
					...where(partition),
					...loginsStartingWith(loginPrefix),
					...nameStartingWith(namePrefix),
					...containingWords(search),
				}),
			),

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

/**
 * The filter for logins starting with a prefix: an **anchored, case-sensitive**
 * regular expression, which MongoDB answers from the `type, logins` index as a
 * range scan of the prefix (an unanchored or case-insensitive one would read
 * the whole index). Every regular-expression metacharacter of the prefix is
 * escaped, so `.` and `+` match themselves.
 */
function loginsStartingWith(prefix: string | undefined): LoginsFilter {
	return prefix === undefined
		? {}
		: {
				// `$type` makes the partial `loginUnique` index eligible, which
				// only serves queries that imply its filter.
				logins: { $type: 'string', $regex: `^${escapeRegex(prefix)}` },
			};
}

/**
 * The filter for display names starting with a prefix: an anchored,
 * case-sensitive regular expression over the folded `nameKey`, a range scan of
 * the `type, nameKey` index, with every metacharacter escaped.
 */
function nameStartingWith(prefix: string | undefined): NameFilter {
	return prefix === undefined
		? {}
		: { nameKey: { $regex: `^${escapeRegex(prefix)}` } };
}

/**
 * The filter for words found anywhere inside a login or the name key: for each
 * word, an unanchored `$regex` on the logins or on `nameKey`, the words
 * ANDed. A scan of the type's users, not an index range. The word is folded
 * and plain text: {@link searchPattern} makes it match the accented spellings
 * and escapes what a pattern would read.
 */
function containingWords(
	words: readonly string[] | undefined,
): Pick<NonNullable<Parameters<Users['count']>[0]>, '$and'> {
	return words === undefined
		? {}
		: {
				$and: words.map((word) => {
					const $regex = searchPattern(word);
					return { $or: [{ logins: { $regex } }, { nameKey: { $regex } }] };
				}),
			};
}

function escapeRegex(text: string): string {
	return text.replace(/[\\^$.*+?()[\]{}|/-]/g, '\\$&');
}
