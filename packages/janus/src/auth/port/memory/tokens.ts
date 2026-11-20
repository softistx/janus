import type { Id } from '../../../ids/id';
import type { TokenKind, TokenRecord, TokenStore } from '../types';
import { copy } from './copy';

/** The token store in memory, by token hash. */
export function memoryTokenStore(): TokenStore {
	const byTokenHash = new Map<string, TokenRecord>();

	return {
		async insertToken(record) {
			if (byTokenHash.has(record.tokenHash)) return;
			byTokenHash.set(record.tokenHash, copy(record));
		},

		async consumeToken(tokenHash, kind, at, userId) {
			return consume(byTokenHash, tokenHash, kind, at, userId);
		},

		async countAttempt(tokenHash, kind) {
			return count(byTokenHash, tokenHash, kind);
		},

		async findToken(tokenHash, kind) {
			const stored = byTokenHash.get(tokenHash);
			return stored === undefined || stored.kind !== kind ? null : copy(stored);
		},

		async spendUserTokens(userId, kind, at, except) {
			let spent = 0;

			for (const [tokenHash, stored] of byTokenHash) {
				if (
					tokenHash !== except &&
					stored.userId === userId &&
					stored.kind === kind &&
					stored.spentAt === null
				) {
					byTokenHash.set(tokenHash, { ...stored, spentAt: new Date(at) });
					spent += 1;
				}
			}

			return spent;
		},

		async deleteUserTokens(userId) {
			let deleted = 0;

			for (const [tokenHash, stored] of byTokenHash) {
				if (stored.userId === userId) {
					byTokenHash.delete(tokenHash);
					deleted += 1;
				}
			}

			return deleted;
		},

		async deleteExpiredTokens(before) {
			let deleted = 0;

			for (const [tokenHash, stored] of byTokenHash) {
				if (stored.expiresAt.getTime() <= before.getTime()) {
					byTokenHash.delete(tokenHash);
					deleted += 1;
				}
			}

			return deleted;
		},
	};
}

/**
 * Spends the token and answers it as it was. No `await` between the read and
 * the write: on one event loop that is what makes the pair a single
 * conditional write. With `userId`, another user's token matches nothing.
 */
function consume(
	byTokenHash: Map<string, TokenRecord>,
	tokenHash: string,
	kind: TokenKind,
	at: Date,
	userId: Id | undefined,
): TokenRecord | null {
	const stored = byTokenHash.get(tokenHash);
	if (stored === undefined || stored.kind !== kind) return null;
	if (userId !== undefined && stored.userId !== userId) return null;

	const before = copy(stored);
	if (stored.spentAt === null) {
		byTokenHash.set(tokenHash, { ...stored, spentAt: new Date(at) });
	}

	return before;
}

/** Counts one attempt: the same single conditional write, no `await` between the read and the write. */
function count(
	byTokenHash: Map<string, TokenRecord>,
	tokenHash: string,
	kind: TokenKind,
): TokenRecord | null {
	const stored = byTokenHash.get(tokenHash);
	if (stored === undefined || stored.kind !== kind) return null;
	if (stored.spentAt !== null) return copy(stored);

	const counted = { ...stored, attempts: stored.attempts + 1 };
	byTokenHash.set(tokenHash, counted);
	return copy(counted);
}
