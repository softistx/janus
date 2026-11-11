import type { InvitationStore } from '@softistx/janus';
import {
	getCollection,
	type SyncOptions,
	type SyncReport,
	syncCollections,
} from '@softistx/mongo';
import type { Db } from 'mongodb';
import { invitations } from '../collections';
import { run } from '../translate';
import {
	countPendingInvitations,
	countScopeInvitations,
	findInvitation,
	findInvitationByCodeHash,
	listScopeInvitations,
} from './read';
import {
	deleteScopeInvitations,
	insertInvitation,
	updateInvitation,
} from './write';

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
	const context = { collection: getCollection(db, invitations) };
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
