import {
	type Id,
	type InvitationPatch,
	type InvitationRecord,
	type InvitationStore,
	StoreConflict,
} from '@softistx/janus';
import {
	type DocumentOf,
	getCollection,
	type SyncOptions,
	type SyncReport,
	syncCollections,
} from '@softistx/mongo';
import type { Db } from 'mongodb';
import { invitations } from '../collections';
import { run, settle, unexpectedDuplicate } from '../translate';

type InvitationDocument = DocumentOf<typeof invitations>;

function toDocument(record: InvitationRecord): InvitationDocument {
	return {
		_id: record.id,
		scope: record.scope,
		email: record.email,
		name: record.name,
		role: record.role,
		locale: record.locale,
		codeHash: record.codeHash,
		invitedBy: record.invitedBy,
		status: record.status,
		version: record.version,
		createdAt: record.createdAt,
		updatedAt: record.updatedAt,
		expiresAt: record.expiresAt,
		acceptedBy: record.acceptedBy,
		acceptedAt: record.acceptedAt,
		revokedAt: record.revokedAt,
	};
}

// Rebuilt field by field, never spread: a spread would hand the core `_id`
// and the `id` getter `@softistx/mongo` adds.
function toRecord(document: InvitationDocument): InvitationRecord {
	return {
		id: document._id,
		scope: document.scope,
		email: document.email,
		name: document.name,
		role: document.role,
		locale: document.locale,
		codeHash: document.codeHash,
		invitedBy: document.invitedBy as Id,
		status: document.status,
		version: document.version,
		createdAt: document.createdAt,
		updatedAt: document.updatedAt,
		expiresAt: document.expiresAt,
		acceptedBy: document.acceptedBy as Id | null,
		acceptedAt: document.acceptedAt,
		revokedAt: document.revokedAt,
	};
}

/** The patch without its absent keys: a key set to `undefined` is absent, never an erasure. */
function definedOnly(patch: InvitationPatch): Record<string, unknown> {
	return Object.fromEntries(
		Object.entries(patch).filter(([, value]) => value !== undefined),
	);
}

/** Which index refused a write: the pending one, as opposed to `_id` or the code hash. */
function onPendingIndex(
	keyPattern: Readonly<Record<string, unknown>> | undefined,
) {
	return (
		keyPattern?.['scope'] !== undefined && keyPattern?.['email'] !== undefined
	);
}

/**
 * The `InvitationStore` of `@softistx/janus`' opt-in invitations port, over
 * one MongoDB database.
 *
 * ```ts
 * await syncMongoInvitations(db); // a deployment step: creates the indexes
 * const store = createMongoInvitations(db); // an InvitationStore
 * ```
 *
 * Every conditional write is one driver call. `updateInvitation` is one
 * `findOneAndUpdate` whose filter holds the version, so of concurrent claims
 * on one version exactly one matches. The rule "one pending invitation per
 * scope and address" is a partial unique index, not a read before a write.
 *
 * `deleteExpiredInvitations` is not implemented: a TTL index drops lapsed
 * invitations (after a grace).
 */
export function createMongoInvitations(db: Db): InvitationStore {
	const collection = getCollection(db, invitations);
	const run$ = <T>(operation: string, body: () => Promise<T>) =>
		run('invitations', operation, body);

	return {
		insertInvitation: (record) =>
			run$('insertInvitation', async () => {
				const outcome = await settle(
					collection.raw.insertOne(toDocument(record)),
				);
				if (!('duplicate' in outcome)) return true;

				// Idempotent under retry: an invitation with this id is already there.
				if ((await collection.findById(record.id)) !== undefined) return true;
				if (onPendingIndex(outcome.duplicate.keyPattern)) return false;
				throw unexpectedDuplicate(
					'invitations',
					'insertInvitation',
					outcome.duplicate,
				);
			}),

		findInvitation: (id) =>
			run$('findInvitation', async () => {
				const found = await collection.findById(id);
				return found === undefined ? null : toRecord(found);
			}),

		findInvitationByCodeHash: (codeHash) =>
			run$('findInvitationByCodeHash', async () => {
				const found = await collection.raw.findOne({ codeHash });
				return found === null ? null : toRecord(found);
			}),

		listScopeInvitations: (scope, { status, first, after }) =>
			run$('listScopeInvitations', async () => {
				// One more than the page, to know whether another follows.
				const found = await collection.raw
					.find({
						scope,
						...(status === null ? {} : { status }),
						...(after === null ? {} : { _id: { $gt: after } }),
					})
					.sort({ _id: 1 })
					.limit(first + 1)
					.toArray();
				const items = found.slice(0, first).map(toRecord);
				const last = items.at(-1);

				return {
					items,
					nextCursor:
						found.length > first && last !== undefined ? last.id : null,
				};
			}),

		countPendingInvitations: (scope, now) =>
			run$('countPendingInvitations', () =>
				collection.raw.countDocuments({
					scope,
					status: 'pending',
					expiresAt: { $gt: now },
				}),
			),

		updateInvitation: (id, ifVersion, patch) =>
			run$('updateInvitation', async () => {
				const outcome = await settle(
					collection.raw.findOneAndUpdate(
						{ _id: id, version: ifVersion },
						{ $set: definedOnly(patch), $inc: { version: 1 } },
						{ returnDocument: 'after' },
					),
				);
				if ('duplicate' in outcome) {
					if (!onPendingIndex(outcome.duplicate.keyPattern)) {
						throw unexpectedDuplicate(
							'invitations',
							'updateInvitation',
							outcome.duplicate,
						);
					}
					throw new StoreConflict(
						'pending',
						'updateInvitation: another pending invitation holds this scope and address',
						{ operation: 'updateInvitation', cause: outcome.duplicate },
					);
				}
				if (outcome.written !== null) return toRecord(outcome.written);

				// No match: the id is absent, or the version moved.
				const current = await collection.findById(id);
				if (current === undefined) return null;
				throw new StoreConflict(
					'version',
					`updateInvitation: expected version ${ifVersion}, found ${current.version}`,
					{
						expectedVersion: ifVersion,
						actualVersion: current.version,
						operation: 'updateInvitation',
					},
				);
			}),

		deleteScopeInvitations: (scope) =>
			run$('deleteScopeInvitations', async () => {
				const result = await collection.raw.deleteMany({ scope });
				return result.deletedCount;
			}),
	};
}

/**
 * Creates the `invitations` collection, its validator and its indexes, and
 * says what it changed. A deployment step, and a separate one, because
 * invitations are opt-in.
 */
export function syncMongoInvitations(
	db: Db,
	options?: SyncOptions,
): Promise<SyncReport[]> {
	return syncCollections(db, [invitations], options);
}
