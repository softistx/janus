import type { OAuthRotation, OAuthStore } from '@softistx/janus-oauth';
import type { ClientSession, Db } from 'mongodb';
import { toAccessDocument, toRefresh, toRefreshDocument } from '../records';
import { inTransaction } from '../transaction';
import { run } from '../translate';
import type { StoreContext } from './context';
import { decode, encode, keyOf } from './scope';

type NextTokens = Parameters<OAuthStore['rotateRefreshToken']>[1];

/**
 * The rotation, the one method that writes several documents and so the one
 * that runs in a transaction, and the claim of a tolerated use of the token it
 * spent.
 */
export function rotateStore(
	context: StoreContext,
	db: Db,
): Pick<OAuthStore, 'rotateRefreshToken'> &
	Required<Pick<OAuthStore, 'claimRefreshReuse'>> {
	return {
		claimRefreshReuse: (tokenHash, limit) =>
			run('claimRefreshReuse', () => claim(context, tokenHash, limit)),
		rotateRefreshToken: (currentHash, next, now) =>
			run('rotateRefreshToken', () =>
				inTransaction(db, (session) =>
					rotate(context, session, currentHash, next, now),
				),
			),
	};
}

/**
 * One conditional update, never a read followed by a write: of concurrent
 * claims on a document, each one that matches has counted itself before the
 * next is evaluated, so no more than `limit` match. A token rotated before this
 * counter existed has none, which `$not: { $gte }` matches.
 */
async function claim(
	{ collections, partition }: StoreContext,
	tokenHash: string,
	limit: number,
): Promise<boolean> {
	const result = await collections.refresh.updateOne(
		{
			_id: keyOf(partition, tokenHash),
			rotatedAt: { $ne: null },
			revokedAt: null,
			toleratedUses: { $not: { $gte: limit } },
		},
		{ $inc: { toleratedUses: 1 } },
	);
	return result.modifiedCount === 1;
}

/**
 * The body of the transaction, which the driver may run again after a
 * write conflict: it reads and writes through `session` only, and its
 * inserts are upserts that change nothing when the document is there.
 */
async function rotate(
	{ collections, partition }: StoreContext,
	session: ClientSession,
	currentHash: string,
	next: NextTokens,
	now: Date,
): Promise<OAuthRotation> {
	const { access, refresh } = collections;
	// The single-document claim: of concurrent calls, one matches
	// `rotatedAt: null`.
	const before = await refresh.findOneAndUpdate(
		{
			_id: keyOf(partition, currentHash),
			revokedAt: null,
			rotatedAt: null,
			expiresAt: { $gt: now },
		},
		{ $set: { rotatedAt: new Date(now.getTime()) } },
		{ returnDocument: 'before', session },
	);

	if (before === null) {
		const found = await refresh.findOne(
			{ _id: keyOf(partition, currentHash) },
			{ session },
		);
		if (found === null || found.revokedAt !== null) {
			return { status: 'absent' };
		}
		if (found.rotatedAt !== null) {
			return {
				status: 'reused',
				previous: toRefresh(decode(partition, found)),
			};
		}
		return { status: 'absent' };
	}

	const { _id: accessId, ...accessFields } = encode(
		partition,
		toAccessDocument(next.accessToken),
	);
	await access.updateOne(
		{ _id: accessId },
		{ $setOnInsert: accessFields },
		{ upsert: true, session },
	);
	const { _id: refreshId, ...refreshFields } = encode(
		partition,
		toRefreshDocument(next.refreshToken),
	);
	await refresh.updateOne(
		{ _id: refreshId },
		{ $setOnInsert: refreshFields },
		{ upsert: true, session },
	);
	return { status: 'rotated', previous: toRefresh(decode(partition, before)) };
}
