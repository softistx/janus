import { MAX_PAGE_SIZE } from '../../pagination/cursor-page';
import type { ApiKeyStore } from '../port/types';

/**
 * How many standing keys a user holds at `now` — not revoked, not lapsed —
 * counted up to `stopAt`: past it the answer is only "too many", so the
 * walk through the user's keys ends there.
 */
export async function countStanding(
	keys: ApiKeyStore,
	userId: string,
	now: Date,
	stopAt: number,
): Promise<number> {
	let standing = 0;
	let after: string | null = null;
	do {
		const page = await keys.listUserApiKeys(userId, {
			first: MAX_PAGE_SIZE,
			after,
		});
		for (const key of page.items) {
			if (
				key.revokedAt === null &&
				(key.expiresAt === null || key.expiresAt.getTime() > now.getTime())
			) {
				standing += 1;
			}
		}
		after = page.nextCursor;
	} while (after !== null && standing < stopAt);
	return standing;
}
