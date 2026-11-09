import { StoreConflict } from '../../../errors/janus-error';
import type { InvitationId, InvitationRecord, InvitationStore } from '../types';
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
	const byId = new Map<InvitationId, InvitationRecord>();

	const holdsPending = (record: InvitationRecord): boolean => {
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
	};

	return {
		async insertInvitation(record) {
			if (byId.has(record.id)) return true;
			if (record.status === 'pending' && holdsPending(record)) return false;
			byId.set(record.id, copy(record));
			return true;
		},

		async findInvitation(id) {
			const stored = byId.get(id);
			return stored === undefined ? null : copy(stored);
		},

		async findInvitationByCodeHash(codeHash) {
			for (const stored of byId.values()) {
				if (stored.codeHash === codeHash) return copy(stored);
			}
			return null;
		},

		async listScopeInvitations(scope, { status, first, after }) {
			// A Map keeps insertion order, not id order.
			const ids = [...byId.values()]
				.filter(
					(invitation) =>
						invitation.scope === scope &&
						(status === null || invitation.status === status),
				)
				.map((invitation) => invitation.id)
				.filter((id) => after === null || id > after)
				.sort();
			const pageIds = ids.slice(0, first);
			const last = pageIds.at(-1);

			return {
				items: pageIds.map((id) => copy(byId.get(id) as InvitationRecord)),
				nextCursor: ids.length > first && last !== undefined ? last : null,
			};
		},

		async countPendingInvitations(scope, now) {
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
		},

		async updateInvitation(id, ifVersion, patch) {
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
			if (next.status === 'pending' && holdsPending(next)) {
				throw new StoreConflict(
					'pending',
					'updateInvitation: another pending invitation holds this scope and address',
					{ operation: 'updateInvitation' },
				);
			}

			byId.set(id, copy(next));
			return copy(next);
		},

		async deleteScopeInvitations(scope) {
			return deleteWhere(byId, (stored) => stored.scope === scope);
		},

		async deleteExpiredInvitations(before) {
			return deleteWhere(
				byId,
				(stored) => stored.expiresAt.getTime() <= before.getTime(),
			);
		},
	};
}

/** A key present with `undefined` is absent, never an erasure. */
function definedOnly<T extends object>(patch: T): Partial<T> {
	return Object.fromEntries(
		Object.entries(patch).filter(([, value]) => value !== undefined),
	) as Partial<T>;
}

function deleteWhere(
	byId: Map<InvitationId, InvitationRecord>,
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
