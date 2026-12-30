import type { OAuthStore } from '../types';
import type { MemoryContext } from './context';

export function expiredStore({
	clients,
	requests,
	codes,
	devices,
	access,
	refresh,
	reuses,
	endedSessions,
}: MemoryContext): Required<Pick<OAuthStore, 'deleteExpiredOAuthRecords'>> {
	return {
		async deleteExpiredOAuthRecords(before) {
			const t = before.getTime();
			let deleted = 0;
			const sweep = <V extends { expiresAt: Date | null }>(
				map: Map<string, V>,
			) => {
				for (const [key, one] of map) {
					if (one.expiresAt !== null && one.expiresAt.getTime() <= t) {
						map.delete(key);
						deleted += 1;
					}
				}
			};
			sweep(clients);
			sweep(requests);
			sweep(codes);
			sweep(devices);
			sweep(access);
			sweep(refresh);
			sweep(endedSessions);
			for (const hash of reuses.keys()) {
				if (!refresh.has(hash)) reuses.delete(hash);
			}
			return deleted;
		},
	};
}
