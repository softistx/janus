import type { SocialLinkRecord, SocialLinkStore } from '../types';
import { copy } from './copy';

/**
 * The social link store in memory, by `(provider, accountId)`: bytes compared
 * as they are, so `'Abc'` and `'abc'` are two accounts.
 *
 * `insertSocialLink` checks and writes with no `await` between the two, which
 * on one event loop is what an atomic insert-if-absent is.
 */
export function memorySocialLinkStore(): SocialLinkStore {
	const byPair = new Map<string, SocialLinkRecord>();

	return {
		async insertSocialLink(record) {
			const key = keyOf(record.provider, record.accountId);
			const held = byPair.get(key);
			if (held !== undefined) return copy(held);

			byPair.set(key, copy(record));
			return copy(record);
		},

		async findSocialLink(provider, accountId) {
			const stored = byPair.get(keyOf(provider, accountId));
			return stored === undefined ? null : copy(stored);
		},

		async listUserSocialLinks(userId) {
			return [...byPair.values()]
				.filter((link) => link.userId === userId)
				.map(copy);
		},

		async countSocialLinks(provider) {
			let count = 0;
			for (const link of byPair.values()) {
				if (link.provider === provider) count += 1;
			}
			return count;
		},

		async deleteSocialLink(userId, provider, accountId) {
			const key = keyOf(provider, accountId);
			if (byPair.get(key)?.userId !== userId) return false;

			byPair.delete(key);
			return true;
		},

		async deleteUserSocialLinks(userId) {
			let deleted = 0;

			for (const [key, stored] of byPair) {
				if (stored.userId === userId) {
					byPair.delete(key);
					deleted += 1;
				}
			}

			return deleted;
		},
	};
}

/** An unambiguous key: a JSON array cannot be confused across the two parts. */
function keyOf(provider: string, accountId: string): string {
	return JSON.stringify([provider, accountId]);
}
