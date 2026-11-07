import type { PasskeyRecord, PasskeyStore } from '../types';
import { copy } from './copy';

/**
 * The passkey store in memory, by `credentialId`: bytes compared as they are.
 *
 * Each method checks and writes with no `await` between the two, which on one
 * event loop is what an atomic insert-if-absent or conditional write is.
 */
export function memoryPasskeyStore(): PasskeyStore {
	const byCredential = new Map<string, PasskeyRecord>();

	return {
		async insertPasskey(record) {
			const held = byCredential.get(record.credentialId);
			if (held !== undefined) return copy(held);

			byCredential.set(record.credentialId, copy(record));
			return copy(record);
		},

		async findPasskey(credentialId) {
			const stored = byCredential.get(credentialId);
			return stored === undefined ? null : copy(stored);
		},

		async listUserPasskeys(userId) {
			return [...byCredential.values()]
				.filter((passkey) => passkey.userId === userId)
				.map(copy);
		},

		async recordPasskeyUse(userId, credentialId, use, ifCounter) {
			const stored = byCredential.get(credentialId);
			if (stored?.userId !== userId || stored.counter !== ifCounter) {
				return null;
			}

			const updated: PasskeyRecord = {
				...stored,
				counter: use.counter,
				backedUp: use.backedUp,
				lastUsedAt: new Date(use.lastUsedAt),
			};
			byCredential.set(credentialId, updated);
			return copy(updated);
		},

		async renamePasskey(userId, credentialId, name) {
			const stored = byCredential.get(credentialId);
			if (stored?.userId !== userId) return false;

			byCredential.set(credentialId, { ...stored, name });
			return true;
		},

		async deletePasskey(userId, credentialId) {
			if (byCredential.get(credentialId)?.userId !== userId) return false;

			byCredential.delete(credentialId);
			return true;
		},

		async deleteUserPasskeys(userId) {
			let deleted = 0;

			for (const [key, stored] of byCredential) {
				if (stored.userId === userId) {
					byCredential.delete(key);
					deleted += 1;
				}
			}

			return deleted;
		},
	};
}
