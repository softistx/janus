import type { Id, TokenKind, TokenRecord, TokenStore } from '@softistx/janus';
import { getCollection, type TypedCollection } from '@softistx/mongo';
import type { Db } from 'mongodb';
import { partitionedTokens, tokens } from '../collections';
import { decode, encode, keyOf, type Partition, where } from '../partition';
import { run, settle } from '../translate';
import { toToken, toTokenDocument } from './records';

type Tokens = TypedCollection<typeof tokens>;

export function tokenStore(db: Db, partition: Partition = null): TokenStore {
	const collection = getCollection(
		db,
		partition === null
			? tokens
			: (partitionedTokens as unknown as typeof tokens),
	);
	const run$ = <T>(operation: string, body: () => Promise<T>) =>
		run('tokens', operation, body);

	return {
		insertToken: (record) =>
			run$('insertToken', async () => {
				// `_id` is the hash, the only unique index: a duplicate is a retry.
				await settle(
					collection.raw.insertOne(encode(partition, toTokenDocument(record))),
				);
			}),

		consumeToken: (tokenHash, kind, at, userId) =>
			run$('consumeToken', () =>
				consumeToken(collection, partition, tokenHash, kind, at, userId),
			),

		countAttempt: (tokenHash, kind) =>
			run$('countAttempt', () =>
				countAttempt(collection, partition, tokenHash, kind),
			),

		findToken: (tokenHash, kind) =>
			run$('findToken', async () => {
				const found = await collection.raw.findOne({
					_id: keyOf(partition, tokenHash),
					kind,
				});
				return found === null ? null : toToken(decode(partition, found));
			}),

		spendUserTokens: (userId, kind, at, except) =>
			run$('spendUserTokens', async () => {
				// Each document is matched and written in one step, as
				// `consumeToken` does: a token it spends at the same moment is
				// counted by exactly one of the two.
				const result = await collection.raw.updateMany(
					{
						userId,
						...where(partition),
						kind,
						spentAt: null,
						...(except === undefined
							? {}
							: { _id: { $ne: keyOf(partition, except) } }),
					},
					{ $set: { spentAt: at } },
				);
				return result.modifiedCount;
			}),

		deleteUserTokens: (userId) =>
			run$('deleteUserTokens', async () => {
				const result = await collection.raw.deleteMany({
					userId,
					...where(partition),
				});
				return result.deletedCount;
			}),
	};
}

async function consumeToken(
	collection: Tokens,
	partition: Partition,
	tokenHash: string,
	kind: TokenKind,
	at: Date,
	userId: Id | undefined,
): Promise<TokenRecord | null> {
	// **One conditional write**, answering the document as it was
	// before it. The pipeline keeps a first `spentAt`, so exactly one
	// caller ever reads `spentAt: null`.
	const before = await collection.raw.findOneAndUpdate(
		{
			_id: keyOf(partition, tokenHash),
			kind,
			...(userId === undefined ? {} : { userId }),
		},
		[{ $set: { spentAt: { $ifNull: ['$spentAt', at] } } }],
		{ returnDocument: 'before' },
	);
	return before === null ? null : toToken(decode(partition, before));
}

async function countAttempt(
	collection: Tokens,
	partition: Partition,
	tokenHash: string,
	kind: TokenKind,
): Promise<TokenRecord | null> {
	// **One conditional write**, answering the document after it: an
	// unspent token gets one more attempt, atomically. A spent one is
	// matched by the second read below, and written nothing.
	const after = await collection.raw.findOneAndUpdate(
		{ _id: keyOf(partition, tokenHash), kind, spentAt: null },
		{ $inc: { attempts: 1 } },
		{ returnDocument: 'after' },
	);
	if (after !== null) return toToken(decode(partition, after));
	const spent = await collection.raw.findOne({
		_id: keyOf(partition, tokenHash),
		kind,
	});
	return spent === null ? null : toToken(decode(partition, spent));
}
