import type { OAuthStore } from '../types';
import type { MemoryContext } from './context';
import { copy, copyAccess, hashed } from './records';

export function rotateStore({
	access,
	refresh,
	reuses,
}: MemoryContext): Pick<OAuthStore, 'rotateRefreshToken'> &
	Required<Pick<OAuthStore, 'claimRefreshReuse'>> {
	return {
		// No await between the read and the write: atomic in one process.
		async claimRefreshReuse(tokenHash, limit) {
			const found = refresh.get(tokenHash);
			if (
				found === undefined ||
				found.rotatedAt === null ||
				found.revokedAt !== null
			) {
				return false;
			}
			const used = reuses.get(tokenHash) ?? 0;
			if (used >= limit) return false;
			reuses.set(tokenHash, used + 1);
			return true;
		},
		async rotateRefreshToken(currentHash, next, now) {
			hashed(next.accessToken.tokenHash, 'accessToken.tokenHash');
			hashed(next.refreshToken.tokenHash, 'refreshToken.tokenHash');
			const found = refresh.get(currentHash);
			if (found === undefined || found.revokedAt !== null) {
				return { status: 'absent' };
			}
			if (found.rotatedAt !== null) {
				return { status: 'reused', previous: copy(found) };
			}
			if (found.expiresAt.getTime() <= now.getTime()) {
				return { status: 'absent' };
			}
			refresh.set(currentHash, {
				...found,
				rotatedAt: new Date(now.getTime()),
			});
			if (!access.has(next.accessToken.tokenHash)) {
				access.set(next.accessToken.tokenHash, copyAccess(next.accessToken));
			}
			if (!refresh.has(next.refreshToken.tokenHash)) {
				refresh.set(next.refreshToken.tokenHash, copy(next.refreshToken));
			}
			return { status: 'rotated', previous: copy(found) };
		},
	};
}
