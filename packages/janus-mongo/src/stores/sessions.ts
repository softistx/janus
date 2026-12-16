import type { SessionStore } from '@softistx/janus';
import { getCollection, type TypedCollection } from '@softistx/mongo';
import type { Db } from 'mongodb';
import { partitionedSessions, sessions } from '../collections';
import { decode, encode, keyOf, type Partition, where } from '../partition';
import { run, settle, unexpectedDuplicate } from '../translate';
import { toSession, toSessionDocument } from './records';

type Sessions = TypedCollection<typeof sessions>;

export function sessionStore(
	db: Db,
	partition: Partition = null,
): SessionStore {
	const collection = getCollection(
		db,
		partition === null
			? sessions
			: (partitionedSessions as unknown as typeof sessions),
	);
	const out = (document: Parameters<typeof toSession>[0]) =>
		toSession(decode(partition, document));
	const run$ = <T>(operation: string, body: () => Promise<T>) =>
		run('sessions', operation, body);

	return {
		insertSession: (record) =>
			run$('insertSession', async () => {
				const outcome = await settle(
					collection.raw.insertOne(
						encode(partition, toSessionDocument(record)),
					),
				);
				if (!('duplicate' in outcome)) return;

				// Idempotent under retry: a session with this id is already there.
				if (
					(await collection.findById(keyOf(partition, record.id))) !== undefined
				)
					return;
				throw unexpectedDuplicate(
					'sessions',
					'insertSession',
					outcome.duplicate,
				);
			}),

		findSessionByTokenHash: (tokenHash) =>
			run$('findSessionByTokenHash', async () => {
				const found = await collection.findFirst({
					tokenHash,
					...where(partition),
				});
				return found === undefined ? null : out(found);
			}),

		extendSession: (id, expiresAt, lastUsedAt) =>
			run$('extendSession', async () => {
				// `revokedAt: null` in the filter: an extension racing a revocation
				// matches nothing, and never brings the session back.
				const written = await collection.raw.findOneAndUpdate(
					{ _id: keyOf(partition, id), revokedAt: null },
					{
						$set:
							lastUsedAt === undefined
								? { expiresAt }
								: { expiresAt, lastUsedAt },
					},
					{ returnDocument: 'after' },
				);
				return written === null ? null : out(written);
			}),

		reauthenticateSession: (id, at, amr) =>
			run$('reauthenticateSession', async () => {
				// The same filter as an extension's: a confirmation racing a
				// revocation matches nothing. One update merges the proof, so
				// racing writers never lower the stamp or drop a method.
				const written = await collection.raw.findOneAndUpdate(
					{ _id: keyOf(partition, id), revokedAt: null },
					{
						$max: { authenticatedAt: at },
						...(amr === undefined
							? {}
							: { $addToSet: { amr: { $each: [...amr] } } }),
					},
					{ returnDocument: 'after' },
				);
				return written === null ? null : out(written);
			}),

		revokeSession: (id, at) =>
			run$('revokeSession', () => revokeSession(collection, partition, id, at)),

		listUserSessions: (userId, now) =>
			run$('listUserSessions', async () => {
				// Served by the `userId` index; `revokedAt: null` also matches a
				// document that lacks the field, which none does.
				const found = await collection.raw
					.find({
						userId,
						...where(partition),
						revokedAt: null,
						expiresAt: { $gt: now },
					})
					.toArray();
				return found.map((document) => out(document));
			}),

		revokeUserSessions: (userId, at, except, issuedBefore) =>
			run$('revokeUserSessions', () =>
				revokeUserSessions(
					collection,
					partition,
					userId,
					at,
					except,
					issuedBefore,
				),
			),

		deleteUserSessions: (userId) =>
			run$('deleteUserSessions', async () => {
				const result = await collection.raw.deleteMany({
					userId,
					...where(partition),
				});
				return result.deletedCount;
			}),
	};
}

async function revokeSession(
	collection: Sessions,
	partition: Partition,
	id: string,
	at: Date,
): Promise<boolean> {
	// A pipeline, so a session already revoked keeps its first
	// `revokedAt` and still counts as matched.
	const result = await collection.raw.updateOne({ _id: keyOf(partition, id) }, [
		{ $set: { revokedAt: { $ifNull: ['$revokedAt', at] } } },
	]);
	return result.matchedCount === 1;
}

async function revokeUserSessions(
	collection: Sessions,
	partition: Partition,
	userId: string,
	at: Date,
	except: string | undefined,
	issuedBefore: Date | undefined,
): Promise<number> {
	const result = await collection.raw.updateMany(
		{
			userId,
			...where(partition),
			revokedAt: null,
			...(except === undefined
				? {}
				: { _id: { $ne: keyOf(partition, except) } }),
			...(issuedBefore === undefined
				? {}
				: { createdAt: { $lt: issuedBefore } }),
		},
		{ $set: { revokedAt: at } },
	);
	return result.modifiedCount;
}
