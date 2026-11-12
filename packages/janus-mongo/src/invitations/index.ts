import type { InvitationStore } from '@softistx/janus';
import {
	getCollection,
	type SyncOptions,
	type SyncReport,
	syncCollections,
} from '@softistx/mongo';
import type { Db } from 'mongodb';
import { type PartitionOption, partitionOf } from '../partition';
import { run } from '../translate';
import { type InvitationsExpiry, withExpiry } from './expiry';
import { invitationsNamed } from './named';
import {
	countPendingInvitations,
	countScopeInvitations,
	findInvitation,
	findInvitationByCodeHash,
	findPendingInvitation,
	listScopeInvitations,
} from './read';
import {
	deleteScopeInvitations,
	insertInvitation,
	updateInvitation,
} from './write';

/**
 * Where the invitations live, for the store and for its sync. Both take the
 * same options type, and the **same name must be given to both**: the sync
 * creates the validator and the indexes on the collection the store writes to.
 */
export interface InvitationsOptions {
	/**
	 * The name of the invitations collection. Defaults to `'invitations'`
	 * (`'partitionedInvitations'` with a `partition`); set it when the
	 * application already has a collection of that name.
	 */
	collection?: string;
}

/**
 * `createMongoInvitations`' options: where the invitations live, and the
 * partition they belong to (`partition` is for the store only; its sync is
 * `syncMongoInvitationsPartitioned`).
 */
export interface MongoInvitationsOptions
	extends InvitationsOptions,
		PartitionOption {}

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
 * `{ partition }` keeps several scopes' pools in one database: the same store
 * over `partitionedInvitations`, where every key and index is scoped by the
 * partition (run `syncMongoInvitationsPartitioned(db)`).
 *
 * `deleteExpiredInvitations` is not implemented: a TTL index drops lapsed
 * invitations (after a grace).
 */
export function createMongoInvitations(
	db: Db,
	options: MongoInvitationsOptions = {},
): InvitationStore {
	const partition = partitionOf(options, 'createMongoInvitations');
	const definition = invitationsNamed(
		options.collection,
		'createMongoInvitations',
		partition !== null,
	);
	const context = { collection: getCollection(db, definition), partition };
	const run$ = <T>(operation: string, body: () => Promise<T>) =>
		run('invitations', operation, body);

	return {
		insertInvitation: (record) =>
			run$('insertInvitation', () => insertInvitation(context, record)),
		findInvitation: (id) =>
			run$('findInvitation', () => findInvitation(context, id)),
		findInvitationByCodeHash: (codeHash) =>
			run$('findInvitationByCodeHash', () =>
				findInvitationByCodeHash(context, codeHash),
			),
		findPendingInvitation: (scope, email) =>
			run$('findPendingInvitation', () =>
				findPendingInvitation(context, scope, email),
			),
		listScopeInvitations: (scope, query) =>
			run$('listScopeInvitations', () =>
				listScopeInvitations(context, scope, query),
			),
		countScopeInvitations: (scope, filter) =>
			run$('countScopeInvitations', () =>
				countScopeInvitations(context, scope, filter),
			),
		countPendingInvitations: (scope, now) =>
			run$('countPendingInvitations', () =>
				countPendingInvitations(context, scope, now),
			),
		updateInvitation: (id, ifVersion, patch) =>
			run$('updateInvitation', () =>
				updateInvitation(context, id, ifVersion, patch),
			),
		deleteScopeInvitations: (scope) =>
			run$('deleteScopeInvitations', () =>
				deleteScopeInvitations(context, scope),
			),
	};
}

/** `@softistx/mongo`'s sync options, and where the invitations live. */
export interface SyncInvitationsOptions
	extends SyncOptions,
		InvitationsOptions {
	/**
	 * The `expiry` TTL index: the grace before a lapsed invitation is dropped
	 * (30 days by default) and whether accepted, revoked and lapsed pending
	 * invitations are kept.
	 */
	expiry?: InvitationsExpiry;
}

export type { InvitationsExpiry };

/**
 * Creates the invitations collection (`invitations`, or `options.collection`),
 * its validator and its indexes, and says what it changed. A deployment step,
 * and a separate one, because invitations are opt-in. Pass the same
 * `collection` as to `createMongoInvitations`.
 *
 * `expiry` configures the TTL index: `{ graceDays: 7 }` drops a lapsed
 * invitation after a week, `{ keepAccepted: true }` never drops an accepted
 * one, `{ keepRevoked: true }` never drops a revoked one, `{ keepLapsed: true }` a lapsed pending one. A changed `expiry` on a live collection is applied by the sync, which
 * drops and recreates the index.
 */
export function syncMongoInvitations(
	db: Db,
	options: SyncInvitationsOptions = {},
): Promise<SyncReport[]> {
	const { collection, expiry, ...sync } = options;
	const where = 'syncMongoInvitations';
	const definition = withExpiry(
		invitationsNamed(collection, where),
		expiry,
		where,
	);
	return syncCollections(db, [definition], sync);
}

/**
 * `syncMongoInvitations` for the partitioned layout
 * (`createMongoInvitations(db, { partition })`): the `partitionedInvitations`
 * collection (or `options.collection`), every index leading with `partition`.
 * It leaves the default collection alone. Same `expiry` and `collection`
 * options; pass the same `collection` as to the store.
 */
export function syncMongoInvitationsPartitioned(
	db: Db,
	options: SyncInvitationsOptions = {},
): Promise<SyncReport[]> {
	const { collection, expiry, ...sync } = options;
	const where = 'syncMongoInvitationsPartitioned';
	const definition = withExpiry(
		invitationsNamed(collection, where, true),
		expiry,
		where,
	);
	return syncCollections(db, [definition], sync);
}
