import type { OAuthRotation, OAuthStore } from '@nxgt/janus-oauth';
import {
	getCollection,
	type SyncOptions,
	type SyncReport,
	syncCollections,
} from '@nxgt/mongo';
import { type ClientSession, type Db, MongoError } from 'mongodb';
import {
	oauthAccessTokens,
	oauthClients,
	oauthCodes,
	oauthCollections,
	oauthGrants,
	oauthRefreshTokens,
	oauthRequests,
} from './collections';
import {
	toAccess,
	toAccessDocument,
	toClient,
	toClientDocument,
	toCode,
	toCodeDocument,
	toGrant,
	toGrantDocument,
	toRefresh,
	toRefreshDocument,
	toRequest,
	toRequestDocument,
} from './records';
import { duplicateOf, run, unexpectedDuplicate } from './translate';

/**
 * The `OAuthStore` of `@nxgt/janus-oauth`, over one MongoDB database.
 *
 * ```ts
 * await syncMongoOAuth(db); // a deployment step: creates the indexes
 * const store = createMongoOAuth(db); // an OAuthStore
 * const oauth = createOAuthServer({ auth, store, issuer, resources });
 * ```
 *
 * **Every conditional write is one driver call** on a single document, so
 * the database decides who wins:
 *
 * - `consumeOAuthCode` is one `findOneAndUpdate` filtered on
 *   `consumedAt: null` and `expiresAt > now`; the loser reads the document
 *   to tell `replayed` from `absent`;
 * - `consumeAuthorizationRequest` is one `findOneAndDelete`;
 * - `upsertGrant` is one upsert on the unique `(userId, clientId, resource)`
 *   index, and `$setOnInsert` is what keeps an existing grant's `id` and
 *   `createdAt`;
 * - `revokeGrant` keeps a first `revokedAt` with a pipeline update and
 *   **always sweeps the grant's tokens that are still standing**, so a second
 *   call closes the window a racing rotation left.
 *
 * **`rotateRefreshToken` is the one method that writes several documents**,
 * and the port asks it to be all or nothing, so it runs in a transaction:
 * MongoDB must be a replica set or a sharded cluster, as it must be for
 * `@nxgt/janus-mongo`'s relation store. A standalone `mongod` rejects it with
 * a `StoreFailure`.
 *
 * Reads reach for the driver's `findOne` and answer a lapsed or revoked
 * record as it is stored; an absence is `null`, and everything that rejects is
 * a `StoreFailure`.
 *
 * `deleteExpiredOAuthRecords` is not implemented: TTL indexes drop lapsed
 * records, which is what the port asks of a store with its own expiry.
 */
export function createMongoOAuth(db: Db): OAuthStore {
	const clients = getCollection(db, oauthClients).raw;
	const requests = getCollection(db, oauthRequests).raw;
	const codes = getCollection(db, oauthCodes).raw;
	const grants = getCollection(db, oauthGrants).raw;
	const access = getCollection(db, oauthAccessTokens).raw;
	const refresh = getCollection(db, oauthRefreshTokens).raw;

	return {
		// ─── Clients ───────────────────────────────────────────────────────

		upsertClient: (client) =>
			run('upsertClient', async () => {
				await clients.replaceOne({ _id: client.id }, toClientDocument(client), {
					upsert: true,
				});
			}),

		findClient: (id) =>
			run('findClient', async () => {
				const found = await clients.findOne({ _id: id });
				return found === null ? null : toClient(found);
			}),

		deleteClient: (id) =>
			run('deleteClient', async () => {
				const result = await clients.deleteOne({ _id: id });
				return result.deletedCount === 1;
			}),

		// ─── Pending authorization requests ───────────────────────────────

		insertAuthorizationRequest: (request) =>
			run('insertAuthorizationRequest', async () => {
				// `_id` is the only unique index: a duplicate is a retry.
				const duplicate = await duplicateOf(
					requests.insertOne(toRequestDocument(request)),
				);
				if (duplicate !== null && !onId(duplicate)) {
					throw unexpectedDuplicate('insertAuthorizationRequest', duplicate);
				}
			}),

		findAuthorizationRequest: (id) =>
			run('findAuthorizationRequest', async () => {
				const found = await requests.findOne({ _id: id });
				return found === null ? null : toRequest(found);
			}),

		consumeAuthorizationRequest: (id, now) =>
			run('consumeAuthorizationRequest', async () => {
				// One delete answering the document: of concurrent calls, one
				// receives it. A lapsed request is taken out and answers `null`.
				const taken = await requests.findOneAndDelete({ _id: id });
				if (taken === null) return null;
				return taken.expiresAt.getTime() > now.getTime()
					? toRequest(taken)
					: null;
			}),

		// ─── Authorization codes ──────────────────────────────────────────

		insertOAuthCode: (code) =>
			run('insertOAuthCode', async () => {
				const duplicate = await duplicateOf(
					codes.insertOne(toCodeDocument(code)),
				);
				if (duplicate !== null && !onId(duplicate)) {
					throw unexpectedDuplicate('insertOAuthCode', duplicate);
				}
			}),

		consumeOAuthCode: (codeHash, now) =>
			run('consumeOAuthCode', async () => {
				// **One conditional write**, answering the document as it was
				// before: exactly one caller ever matches `consumedAt: null`.
				const spent = await codes.findOneAndUpdate(
					{ _id: codeHash, consumedAt: null, expiresAt: { $gt: now } },
					{ $set: { consumedAt: new Date(now.getTime()) } },
					{ returnDocument: 'before' },
				);
				if (spent !== null) return { status: 'consumed', code: toCode(spent) };

				// Not matched: spent before (a replay, even a lapsed one),
				// lapsed unspent, or never there.
				const found = await codes.findOne({ _id: codeHash });
				if (found !== null && found.consumedAt !== null) {
					return { status: 'replayed', code: toCode(found) };
				}
				return { status: 'absent' };
			}),

		// ─── Grants ───────────────────────────────────────────────────────

		upsertGrant: (grant) =>
			run('upsertGrant', async () => {
				const key = {
					userId: grant.userId,
					clientId: grant.clientId,
					resource: grant.resource,
				};
				const document = toGrantDocument(grant);
				// Two concurrent upserts on a new key can both try to insert; the
				// unique index refuses the second, which then finds the first.
				for (let attempt = 0; ; attempt += 1) {
					try {
						const stored = await grants.findOneAndUpdate(
							key,
							{
								$set: {
									scopes: document.scopes,
									updatedAt: document.updatedAt,
									revokedAt: null,
								},
								$setOnInsert: {
									_id: document._id,
									createdAt: document.createdAt,
								},
							},
							{ upsert: true, returnDocument: 'after' },
						);
						if (stored === null) {
							throw new Error('the upsert answered no document');
						}
						return toGrant(stored);
					} catch (error) {
						const duplicate = await duplicateOf(Promise.reject(error));
						if (duplicate === null) throw error;
						if (attempt === 0 && onKey(duplicate)) continue;
						throw unexpectedDuplicate('upsertGrant', duplicate);
					}
				}
			}),

		findGrant: (id) =>
			run('findGrant', async () => {
				const found = await grants.findOne({ _id: id });
				return found === null ? null : toGrant(found);
			}),

		findUserGrant: (userId, clientId, resource) =>
			run('findUserGrant', async () => {
				const found = await grants.findOne({ userId, clientId, resource });
				return found === null ? null : toGrant(found);
			}),

		listUserGrants: (userId) =>
			run('listUserGrants', async () => {
				const found = await grants.find({ userId }).sort({ _id: 1 }).toArray();
				return found.map(toGrant);
			}),

		revokeGrant: (id, at) =>
			run('revokeGrant', async () => {
				// A pipeline, so a grant already revoked keeps its first
				// `revokedAt` and still counts as matched.
				const result = await grants.updateOne({ _id: id }, [
					{ $set: { revokedAt: { $ifNull: ['$revokedAt', at] } } },
				]);
				if (result.matchedCount !== 1) return false;

				// Always, even when the grant was revoked before: a token stored
				// since (a rotation that raced the first revoke) is closed here.
				const stamp = { $set: { revokedAt: new Date(at.getTime()) } };
				await access.updateMany({ grantId: id, revokedAt: null }, stamp);
				await refresh.updateMany({ grantId: id, revokedAt: null }, stamp);
				return true;
			}),

		revokeUserGrants: (userId, at) =>
			run('revokeUserGrants', async () => {
				const result = await grants.updateMany(
					{ userId, revokedAt: null },
					{ $set: { revokedAt: new Date(at.getTime()) } },
				);
				const stamp = { $set: { revokedAt: new Date(at.getTime()) } };
				await access.updateMany({ userId, revokedAt: null }, stamp);
				await refresh.updateMany({ userId, revokedAt: null }, stamp);
				return result.modifiedCount;
			}),

		deleteUserGrants: (userId) =>
			run('deleteUserGrants', async () => {
				// Grants last: the count is theirs, and a retry after a failure
				// half-way still finds them.
				await access.deleteMany({ userId });
				await refresh.deleteMany({ userId });
				await codes.deleteMany({ userId });
				const result = await grants.deleteMany({ userId });
				return result.deletedCount;
			}),

		// ─── Tokens ───────────────────────────────────────────────────────

		insertAccessToken: (token) =>
			run('insertAccessToken', async () => {
				const duplicate = await duplicateOf(
					access.insertOne(toAccessDocument(token)),
				);
				if (duplicate !== null && !onId(duplicate)) {
					throw unexpectedDuplicate('insertAccessToken', duplicate);
				}
			}),

		findAccessToken: (tokenHash) =>
			run('findAccessToken', async () => {
				const found = await access.findOne({ _id: tokenHash });
				return found === null ? null : toAccess(found);
			}),

		revokeAccessToken: (tokenHash, at) =>
			run('revokeAccessToken', async () => {
				const result = await access.updateOne({ _id: tokenHash }, [
					{ $set: { revokedAt: { $ifNull: ['$revokedAt', at] } } },
				]);
				return result.matchedCount === 1;
			}),

		insertRefreshToken: (token) =>
			run('insertRefreshToken', async () => {
				const duplicate = await duplicateOf(
					refresh.insertOne(toRefreshDocument(token)),
				);
				if (duplicate !== null && !onId(duplicate)) {
					throw unexpectedDuplicate('insertRefreshToken', duplicate);
				}
			}),

		findRefreshToken: (tokenHash) =>
			run('findRefreshToken', async () => {
				const found = await refresh.findOne({ _id: tokenHash });
				return found === null ? null : toRefresh(found);
			}),

		revokeRefreshToken: (tokenHash, at) =>
			run('revokeRefreshToken', async () => {
				const result = await refresh.updateOne({ _id: tokenHash }, [
					{ $set: { revokedAt: { $ifNull: ['$revokedAt', at] } } },
				]);
				return result.matchedCount === 1;
			}),

		rotateRefreshToken: (currentHash, next, now) =>
			run('rotateRefreshToken', () =>
				inTransaction(db, (session) => rotate(session, currentHash, next, now)),
			),
	};

	/**
	 * The body of the transaction, which the driver may run again after a
	 * write conflict: it reads and writes through `session` only, and its
	 * inserts are upserts that change nothing when the document is there.
	 */
	async function rotate(
		session: ClientSession,
		currentHash: string,
		next: Parameters<OAuthStore['rotateRefreshToken']>[1],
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

		const { _id: accessId, ...accessFields } = toAccessDocument(
			next.accessToken,
		);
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
}

/** Attempts a transaction gets when the server labels its failure transient (a write conflict between two rotations). */
const TRANSACTION_ATTEMPTS = 5;

/**
 * Runs `body` in a transaction and commits it, running it again when the
 * server labels the failure `TransientTransactionError`, at most
 * `TRANSACTION_ATTEMPTS` times. **Not the driver's `withTransaction`**, which
 * retries for up to 120 seconds: under an outage a request would hang that
 * long before the port heard of the failure.
 */
async function inTransaction<T>(
	db: Db,
	body: (session: ClientSession) => Promise<T>,
): Promise<T> {
	return db.client.withSession(async (session) => {
		for (let attempt = 1; ; attempt += 1) {
			session.startTransaction();
			try {
				const result = await body(session);
				await commit(session);
				return result;
			} catch (error) {
				await session.abortTransaction().catch(() => undefined);
				const transient =
					error instanceof MongoError &&
					error.hasErrorLabel('TransientTransactionError');
				if (!transient || attempt === TRANSACTION_ATTEMPTS) throw error;
			}
		}
	});
}

/** A commit, asked again once when the server could not say whether it landed (it is idempotent). */
async function commit(session: ClientSession): Promise<void> {
	try {
		await session.commitTransaction();
	} catch (error) {
		if (
			error instanceof MongoError &&
			error.hasErrorLabel('UnknownTransactionCommitResult')
		) {
			await session.commitTransaction();
			return;
		}
		throw error;
	}
}

/** The duplicate is on `_id`, the key of every collection: the insert is a retry. */
function onId(duplicate: { keyPattern?: Readonly<Record<string, unknown>> }) {
	const keys = Object.keys(duplicate.keyPattern ?? {});
	return keys.length === 1 && keys[0] === '_id';
}

/** The duplicate is on the grant's `(userId, clientId, resource)` index. */
function onKey(duplicate: { keyPattern?: Readonly<Record<string, unknown>> }) {
	return 'userId' in (duplicate.keyPattern ?? {});
}

/**
 * Creates the six collections, their validators and their indexes, and says
 * what it changed. Run it twice and the second run sends nothing.
 *
 * A deployment step, never a request-time one: it needs the `dbAdmin` role.
 * An application that deploys with `@nxgt/mongo`'s `syncAll(db)` already
 * syncs them with its own.
 */
export function syncMongoOAuth(
	db: Db,
	options?: SyncOptions,
): Promise<SyncReport[]> {
	return syncCollections(db, oauthCollections, options);
}
