import type { OAuthAccessTokenRecord, OAuthStore } from '../types';
import type { MemoryContext } from './context';
import { copy, copyOrNull, hashed } from './records';

type TokenMethods = Pick<
	OAuthStore,
	| 'insertAccessToken'
	| 'findAccessToken'
	| 'revokeAccessToken'
	| 'insertRefreshToken'
	| 'findRefreshToken'
	| 'revokeRefreshToken'
>;

/** An access token copied, its actor with it. */
function copyAccess(token: OAuthAccessTokenRecord): OAuthAccessTokenRecord {
	const { actor, ...rest } = token;
	return actor === undefined
		? copy(rest)
		: { ...copy(rest), actor: { ...actor } };
}

export function tokenStore({ access, refresh }: MemoryContext): TokenMethods {
	return {
		async insertAccessToken(token) {
			hashed(token.tokenHash, 'tokenHash');
			if (!access.has(token.tokenHash)) {
				access.set(token.tokenHash, copyAccess(token));
			}
		},
		async findAccessToken(tokenHash) {
			const found = access.get(tokenHash);
			return found === undefined ? null : copyAccess(found);
		},
		async revokeAccessToken(tokenHash, at) {
			const found = access.get(tokenHash);
			if (found === undefined) return false;
			if (found.revokedAt === null) {
				access.set(tokenHash, { ...found, revokedAt: new Date(at.getTime()) });
			}
			return true;
		},

		async insertRefreshToken(token) {
			hashed(token.tokenHash, 'tokenHash');
			if (!refresh.has(token.tokenHash)) {
				refresh.set(token.tokenHash, copy(token));
			}
		},
		async findRefreshToken(tokenHash) {
			return copyOrNull(refresh.get(tokenHash));
		},
		async revokeRefreshToken(tokenHash, at) {
			const found = refresh.get(tokenHash);
			if (found === undefined) return false;
			if (found.revokedAt === null) {
				refresh.set(tokenHash, { ...found, revokedAt: new Date(at.getTime()) });
			}
			return true;
		},
	};
}
