import type {
	ApiKeyBoundMethods,
	ApiKeyExpiryNoticeMethods,
	ApiKeyId,
	ApiKeyRecord,
	ApiKeyUpdateMethods,
	ApiKeyUserBoundMethods,
} from '../../types';
import { copy } from '../copy';
import { pageWhere, sameBound } from './pages';

/** The memory store's `bound` capability, over its map. */
export function boundMethods(
	byId: Map<ApiKeyId, ApiKeyRecord>,
): ApiKeyBoundMethods {
	return {
		async listBoundApiKeys(bound, page) {
			return pageWhere(byId, page, (key) => sameBound(key.bound, bound));
		},

		async revokeBoundApiKeys(userId, bound, at) {
			let revoked = 0;

			for (const [id, stored] of byId) {
				if (
					stored.userId === userId &&
					stored.revokedAt === null &&
					sameBound(stored.bound, bound)
				) {
					byId.set(id, { ...stored, revokedAt: new Date(at) });
					revoked += 1;
				}
			}

			return revoked;
		},
	};
}

/** The memory store's `userBound` capability, over its map. */
export function userBoundMethods(
	byId: Map<ApiKeyId, ApiKeyRecord>,
): ApiKeyUserBoundMethods {
	return {
		async listUserBoundApiKeys(userId, bound, page) {
			return pageWhere(
				byId,
				page,
				(key) =>
					key.userId === userId &&
					(bound === null
						? key.bound === undefined
						: sameBound(key.bound, bound)),
			);
		},
	};
}

/** The memory store's `expiryNotice` capability, over its map. */
export function expiryNoticeMethods(
	byId: Map<ApiKeyId, ApiKeyRecord>,
): ApiKeyExpiryNoticeMethods {
	return {
		async listExpiringApiKeys({ now, before, first, after }) {
			return pageWhere(
				byId,
				{ first, after },
				(key) =>
					key.revokedAt === null &&
					key.expiryNotifiedAt === undefined &&
					key.expiresAt !== null &&
					key.expiresAt.getTime() > now.getTime() &&
					key.expiresAt.getTime() <= before.getTime(),
			);
		},

		async markApiKeyExpiryNotified(id, at) {
			const stored = byId.get(id);
			if (stored === undefined || stored.expiryNotifiedAt !== undefined) {
				return false;
			}

			byId.set(id, { ...stored, expiryNotifiedAt: new Date(at) });
			return true;
		},
	};
}

/** The memory store's `update` capability, over its map. */
export function updateMethods(
	byId: Map<ApiKeyId, ApiKeyRecord>,
): ApiKeyUpdateMethods {
	return {
		async updateApiKey(id, patch) {
			const stored = byId.get(id);
			if (stored === undefined || stored.revokedAt !== null) return null;
			// A key is replaced once, the first writer wins, and an edit cannot
			// land on a replaced key: the others write nothing.
			if (stored.replacedBy !== undefined) return null;

			const next: ApiKeyRecord = {
				...stored,
				...(patch.name === undefined ? {} : { name: patch.name }),
				...(patch.scopes === undefined ? {} : { scopes: [...patch.scopes] }),
				...(patch.details === undefined
					? {}
					: { details: structuredClone(patch.details) }),
				...(patch.expiresAt === undefined
					? {}
					: { expiresAt: new Date(patch.expiresAt) }),
				...(patch.replacedBy === undefined
					? {}
					: { replacedBy: patch.replacedBy }),
				...(patch.expiryNotifiedAt === undefined
					? {}
					: { expiryNotifiedAt: new Date(patch.expiryNotifiedAt) }),
			};
			byId.set(id, next);
			return copy(next);
		},
	};
}
