import type { OAuthRotation, OAuthStore } from '@softistx/janus-oauth';
import type { ClientSession, Db } from 'mongodb';
import { toAccessDocument, toRefresh, toRefreshDocument } from '../records';
import { inTransaction } from '../transaction';
import { run } from '../translate';
import type { StoreContext } from './context';
import { decode, encode, keyOf } from './scope';

type NextTokens = Parameters<OAuthStore['rotateRefreshToken']>[1];

/** The one method that writes several documents, so the one that runs in a transaction. */
export function rotateStore(
	context: StoreContext,
	db: Db,
): Pick<OAuthStore, 'rotateRefreshToken'> {
	return {
		rotateRefreshToken: (currentHash, next, now) =>
			run('rotateRefreshToken', () =>
				inTransaction(db, (session) =>
					rotate(context, session, currentHash, next, now),
				),
			),
	};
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
