import type { PgDatabase } from '@softistx/drizzle/pg';
import type { InvitationStore } from '@softistx/janus';
import { type DrizzleAdapterOptions, defineJanusTables } from '../tables';
import { run } from '../translate';
import {
	countPendingInvitations,
	countScopeInvitations,
	findInvitation,
	findInvitationByCodeHash,
	findPendingInvitation,
	listScopeInvitations,
} from './read';
import {
	deleteExpiredInvitations,
	deleteScopeInvitations,
	insertInvitation,
	updateInvitation,
} from './write';

/**
 * The `InvitationStore` of `@softistx/janus`' opt-in invitations port, over
 * one PostgreSQL database through Drizzle.
 *
 * ```ts
 * // the schema file drizzle-kit reads exports `invitations` with the others
 * export const { invitations } = defineJanusTables();
 * const store = createDrizzleInvitations(db, { tables: { invitations } });
 * ```
 *
 * Every write is one statement. `updateInvitation` is one `update … where id
 * and version returning`, so of concurrent claims on one version exactly one
 * matches. The rule "one pending invitation per scope and address" is a
 * partial unique index, not a read before a write.
 *
 * `deleteExpiredInvitations` is implemented: PostgreSQL has no TTL.
 */
export function createDrizzleInvitations(
	db: PgDatabase,
	options: DrizzleAdapterOptions<'invitations'> = {},
): InvitationStore {
	const { invitations } = options.tables ?? defineJanusTables();
	const context = { db, table: invitations };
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
		deleteExpiredInvitations: (before) =>
			run$('deleteExpiredInvitations', () =>
				deleteExpiredInvitations(context, before),
			),
	};
}
