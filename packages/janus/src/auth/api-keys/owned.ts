/** The service keys of one object: the bound keys that no user holds. */

import type { CursorPage } from '../../pagination/cursor-page';
import { MAX_PAGE_SIZE } from '../../pagination/cursor-page';
import type {
	ApiKeyBound,
	ApiKeyPageRequest,
	ApiKeyRecord,
	ApiKeyStore,
} from '../port/types';
import { boundMethods } from './shape';

const READ = 100;

/**
 * One page of the service keys bound to `owner`, in id order: the store's
 * `listBoundApiKeys`, read `READ` at a time and kept when `userId` is `null`,
 * until the page fills (one more is read to know whether another follows).
 */
export async function listOwnedRecords(
	keys: ApiKeyStore,
	owner: ApiKeyBound,
	{ first, after }: ApiKeyPageRequest,
	where: string,
): Promise<CursorPage<ApiKeyRecord>> {
	const store = boundMethods(keys, where);
	const kept: ApiKeyRecord[] = [];
	let cursor = after;
	do {
		const found = await store.list(
			{ type: owner.type, id: owner.id },
			{ first: READ, after: cursor },
		);
		for (const record of found.items) {
			if (record.userId === null) kept.push(record);
		}
		cursor = found.nextCursor;
	} while (cursor !== null && kept.length <= first);

	const items = kept.slice(0, first);
	const last = items.at(-1);
	return {
		items,
		nextCursor: kept.length > first && last !== undefined ? last.id : null,
	};
}

/**
 * How many standing service keys `owner` holds at `now`, counted up to
 * `stopAt`. A key a rotation replaced does not count (its successor does), and
 * neither does `except`, the key being rotated.
 */
export async function countOwnedStanding(
	keys: ApiKeyStore,
	owner: ApiKeyBound,
	now: Date,
	stopAt: number,
	where: string,
	except?: string,
): Promise<number> {
	let standing = 0;
	let after: string | null = null;
	do {
		const page = await listOwnedRecords(
			keys,
			owner,
			{ first: MAX_PAGE_SIZE, after },
			where,
		);
		for (const key of page.items) {
			if (
				key.id !== except &&
				key.replacedBy === undefined &&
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
