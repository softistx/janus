import type { ApiKeyId, ApiKeyRecord, ApiKeyStore } from '../types';
import { copy } from './copy';

/**
 * The API key store in memory: the reference implementation of
 * {@link ApiKeyStore}, shipped for a consumer's unit tests and for an adapter
 * author to compare against.
 *
 * Every method is `async` and every record is copied in and out, as the other
 * in-memory stores do. `touchApiKey` reads and writes with no `await` between
 * the two, so concurrent calls on a stale key see exactly one winner.
 */
export function createMemoryApiKeys(): ApiKeyStore {
	const byId = new Map<ApiKeyId, ApiKeyRecord>();

	return {
		async insertApiKey(record) {
			if (!byId.has(record.id)) byId.set(record.id, copy(record));
		},

		async findApiKey(id) {
			const stored = byId.get(id);
			return stored === undefined ? null : copy(stored);
		},

		async listUserApiKeys(userId, { first, after }) {
			// A Map keeps insertion order, not id order.
			const ids = [...byId.values()]
				.filter((key) => key.userId === userId)
				.map((key) => key.id)
				.filter((id) => after === null || id > after)
				.sort();
			const pageIds = ids.slice(0, first);
			const last = pageIds.at(-1);

			return {
				items: pageIds.map((id) => copy(byId.get(id) as ApiKeyRecord)),
				nextCursor: ids.length > first && last !== undefined ? last : null,
			};
		},

		async touchApiKey(id, at, staleBefore) {
			const stored = byId.get(id);
			if (stored === undefined || stored.revokedAt !== null) return false;
			if (
				stored.lastUsedAt !== null &&
				stored.lastUsedAt.getTime() >= staleBefore.getTime()
			) {
				return false;
			}

			byId.set(id, { ...stored, lastUsedAt: new Date(at) });
			return true;
		},

		async revokeApiKey(id, at) {
			const stored = byId.get(id);
			if (stored === undefined) return false;

			if (stored.revokedAt === null) {
				byId.set(id, { ...stored, revokedAt: new Date(at) });
			}
			return true;
		},

		async revokeUserApiKeys(userId, at) {
			let revoked = 0;

			for (const [id, stored] of byId) {
				if (stored.userId === userId && stored.revokedAt === null) {
					byId.set(id, { ...stored, revokedAt: new Date(at) });
					revoked += 1;
				}
			}

			return revoked;
		},

		async deleteUserApiKeys(userId) {
			return deleteWhere(byId, (stored) => stored.userId === userId);
		},

		async deleteExpiredApiKeys(before) {
			return deleteWhere(
				byId,
				(stored) => stored.expiresAt.getTime() <= before.getTime(),
			);
		},
	};
}

function deleteWhere(
	byId: Map<ApiKeyId, ApiKeyRecord>,
	matches: (stored: ApiKeyRecord) => boolean,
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
