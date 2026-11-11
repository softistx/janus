import { StoreConflict } from '../../../errors/janus-error';
import type {
	InvitationFilter,
	InvitationId,
	InvitationRecord,
	InvitationStore,
} from '../types';
import { copy } from './copy';

/**
 * The invitation store in memory: the reference implementation of
 * {@link InvitationStore}, shipped for a consumer's unit tests and for an
 * adapter author to compare against.
 *
 * Every method is `async` and every record is copied in and out. A write reads
 * and writes with no `await` between the two, so concurrent claims on one
 * version see exactly one winner.
 */
export function createMemoryInvitations(): InvitationStore {
	const byId: Invitations = new Map();

	return {
		insertInvitation: async (record) => insertInvitation(byId, record),
		findInvitation: async (id) => findInvitation(byId, id),
		findInvitationByCodeHash: async (codeHash) =>
			findInvitationByCodeHash(byId, codeHash),
		listScopeInvitations: async (scope, query) =>
			listScopeInvitations(byId, scope, query),
		countScopeInvitations: async (scope, filter) =>
			countScopeInvitations(byId, scope, filter),
		countPendingInvitations: async (scope, now) =>
			countPendingInvitations(byId, scope, now),
		updateInvitation: async (id, ifVersion, patch) =>
			updateInvitation(byId, id, ifVersion, patch),
		deleteScopeInvitations: async (scope) =>
			deleteWhere(byId, (stored) => stored.scope === scope),
		deleteExpiredInvitations: async (before) =>
			deleteWhere(
				byId,
				(stored) => stored.expiresAt.getTime() <= before.getTime(),
			),
	};
}

type Invitations = Map<InvitationId, InvitationRecord>;

function holdsPending(byId: Invitations, record: InvitationRecord): boolean {
	for (const other of byId.values()) {
		if (
			other.id !== record.id &&
			other.status === 'pending' &&
			other.scope === record.scope &&
			other.email === record.email
		) {
			return true;
		}
	}
	return false;
}

function insertInvitation(
	byId: Invitations,
	record: InvitationRecord,
): boolean {
	if (byId.has(record.id)) return true;
	if (record.status === 'pending' && holdsPending(byId, record)) return false;
	byId.set(record.id, copy(record));
	return true;
}

function findInvitation(
	byId: Invitations,
	id: InvitationId,
): InvitationRecord | null {
	const stored = byId.get(id);
	return stored === undefined ? null : copy(stored);
}

function findInvitationByCodeHash(
	byId: Invitations,
	codeHash: string,
): InvitationRecord | null {
	for (const stored of byId.values()) {
		if (stored.codeHash === codeHash) return copy(stored);
	}
	return null;
}

function listScopeInvitations(
	byId: Invitations,
	scope: string,
	{
		status,
		first,
		after,
		role = null,
		ref = null,
		order = 'asc',
		lapsed = null,
	}: Parameters<InvitationStore['listScopeInvitations']>[1],
): { items: InvitationRecord[]; nextCursor: string | null } {
	const desc = order === 'desc';
	// A Map keeps insertion order, not id order.
	const ids = [...byId.values()]
		.filter((invitation) =>
			matches(invitation, scope, { status, role, ref, lapsed }),
		)
		.map((invitation) => invitation.id)
		.filter((id) => after === null || (desc ? id < after : id > after))
		.sort();
	if (desc) ids.reverse();
	const pageIds = ids.slice(0, first);
	const last = pageIds.at(-1);

	return {
		items: pageIds.map((id) => copy(byId.get(id) as InvitationRecord)),
		nextCursor: ids.length > first && last !== undefined ? last : null,
	};
}

function matches(
	invitation: InvitationRecord,
	scope: string,
	filter: InvitationFilter,
): boolean {
	return (
		invitation.scope === scope &&
		(filter.status === null || invitation.status === filter.status) &&
		(filter.role === null || invitation.role === filter.role) &&
		(filter.ref === null || (invitation.ref ?? null) === filter.ref) &&
		keptByLapsed(invitation, filter.lapsed ?? null)
	);
}

/** Lapsed: stored `pending` with `expiresAt` at or before `now`. */
function keptByLapsed(
	invitation: InvitationRecord,
	lapsed: InvitationFilter['lapsed'] | null,
): boolean {
	if (lapsed === null || lapsed === undefined) return true;
	const isLapsed =
		invitation.status === 'pending' &&
		invitation.expiresAt.getTime() <= lapsed.now.getTime();
	return lapsed.mode === 'only' ? isLapsed : !isLapsed;
}

function countScopeInvitations(
	byId: Invitations,
	scope: string,
	filter: InvitationFilter,
): number {
	let count = 0;
	for (const stored of byId.values()) {
		if (matches(stored, scope, filter)) count += 1;
	}
	return count;
}

function countPendingInvitations(
	byId: Invitations,
	scope: string,
	now: Date,
): number {
	let count = 0;
	for (const stored of byId.values()) {
		if (
			stored.scope === scope &&
			stored.status === 'pending' &&
			stored.expiresAt.getTime() > now.getTime()
		) {
			count += 1;
		}
	}
	return count;
}

function updateInvitation(
	byId: Invitations,
	id: InvitationId,
	ifVersion: number,
	patch: Parameters<InvitationStore['updateInvitation']>[2],
): InvitationRecord | null {
	const stored = byId.get(id);
	if (stored === undefined) return null;

	if (stored.version !== ifVersion) {
		throw new StoreConflict(
			'version',
			`updateInvitation: expected version ${ifVersion}, found ${stored.version}`,
			{
				expectedVersion: ifVersion,
				actualVersion: stored.version,
				operation: 'updateInvitation',
			},
		);
	}

	const next: InvitationRecord = {
		...stored,
		...definedOnly(patch),
		version: stored.version + 1,
	};
	if (next.status === 'pending' && holdsPending(byId, next)) {
		throw new StoreConflict(
			'pending',
			'updateInvitation: another pending invitation holds this scope and address',
			{ operation: 'updateInvitation' },
		);
	}

	byId.set(id, copy(next));
	return copy(next);
}

/** A key present with `undefined` is absent, never an erasure. */
function definedOnly<T extends object>(patch: T): Partial<T> {
	return Object.fromEntries(
		Object.entries(patch).filter(([, value]) => value !== undefined),
	) as Partial<T>;
}

function deleteWhere(
	byId: Invitations,
	matches: (stored: InvitationRecord) => boolean,
): number {
	let deleted = 0;

	for (const [id, stored] of byId) {
		if (matches(stored)) {
			byId.delete(id);
			deleted += 1;
		}
	}

	return deleted;
}
