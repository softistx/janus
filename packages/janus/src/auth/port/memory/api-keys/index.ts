import type {
	ApiKeyBoundMethods,
	ApiKeyExpiryNoticeMethods,
	ApiKeyId,
	ApiKeyRecord,
	ApiKeyStore,
	ApiKeyUpdateMethods,
	ApiKeyUserBoundMethods,
} from '../../types';
import { copy } from '../copy';
import {
	boundMethods,
	expiryNoticeMethods,
	updateMethods,
	userBoundMethods,
} from './capabilities';
import { deleteWhere, pageWhere } from './pages';

/**
 * The API key store in memory: the reference implementation of
 * {@link ApiKeyStore}, shipped for a consumer's unit tests and for an adapter
 * author to compare against.
 *
 * Every method is `async` and every record is copied in and out, as the other
 * in-memory stores do. `touchApiKey` reads and writes with no `await` between
 * the two, so concurrent calls on a stale key see exactly one winner. It has
 * every optional capability: `bound`, `userBound`, `expiryNotice` and `update`.
 */
export function createMemoryApiKeys(): ApiKeyStore &
	ApiKeyBoundMethods &
	ApiKeyUserBoundMethods &
	ApiKeyExpiryNoticeMethods &
	ApiKeyUpdateMethods {
	const byId = new Map<ApiKeyId, ApiKeyRecord>();

	return {
		async insertApiKey(record) {
			if (!byId.has(record.id)) byId.set(record.id, copy(record));
		},

		async findApiKey(id) {
			const stored = byId.get(id);
			return stored === undefined ? null : copy(stored);
		},

		async listUserApiKeys(userId, page) {
			return pageWhere(byId, page, (key) => key.userId === userId);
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
				(stored) =>
					stored.expiresAt !== null &&
					stored.expiresAt.getTime() <= before.getTime(),
			);
		},
		...boundMethods(byId),
		...userBoundMethods(byId),
		...expiryNoticeMethods(byId),
		...updateMethods(byId),
	};
}
