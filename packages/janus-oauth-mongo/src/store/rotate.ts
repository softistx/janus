import type { OAuthRotation, OAuthStore } from '@softistx/janus-oauth';
import type { ClientSession, Db } from 'mongodb';
import { toAccessDocument, toRefresh, toRefreshDocument } from '../records';
import { inTransaction } from '../transaction';
import { run } from '../translate';
import type { StoreContext } from './context';

type NextTokens = Parameters<OAuthStore['rotateRefreshToken']>[1];

/** The one method that writes several documents, so the one that runs in a transaction. */
export function rotateStore(
	{ collections }: StoreContext,
	db: Db,
): Pick<OAuthStore, 'rotateRefreshToken'> {
	return {
		rotateRefreshToken: (currentHash, next, now) =>
			run('rotateRefreshToken', () =>
				inTransaction(db, (session) =>
					rotate(collections, session, currentHash, next, now),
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
	{ access, refresh }: StoreContext['collections'],
	session: ClientSession,
	currentHash: string,
	next: NextTokens,
	now: Date,
): Promise<OAuthRotation> {
	// The single-document claim: of concurrent calls, one matches
	// `rotatedAt: null`.
	const before = await refresh.findOneAndUpdate(
		{
			_id: currentHash,
			revokedAt: null,
			rotatedAt: null,
			expiresAt: { $gt: now },
		},
		{ $set: { rotatedAt: new Date(now.getTime()) } },
		{ returnDocument: 'before', session },
	);

	if (before === null) {
		const found = await refresh.findOne({ _id: currentHash }, { session });
		if (found === null || found.revokedAt !== null) {
			return { status: 'absent' };
		}
		if (found.rotatedAt !== null) {
			return { status: 'reused', previous: toRefresh(found) };
		}
		return { status: 'absent' };
	}

	const { _id: accessId, ...accessFields } = toAccessDocument(next.accessToken);
	await access.updateOne(
		{ _id: accessId },
		{ $setOnInsert: accessFields },
		{ upsert: true, session },
	);
	const { _id: refreshId, ...refreshFields } = toRefreshDocument(
		next.refreshToken,
	);
	await refresh.updateOne(
		{ _id: refreshId },
		{ $setOnInsert: refreshFields },
		{ upsert: true, session },
	);
	return { status: 'rotated', previous: toRefresh(before) };
}
