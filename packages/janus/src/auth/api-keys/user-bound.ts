/** One user's keys filtered on their bound object: the store's own method, or a scan of the user's keys. */

import type { Id } from '../../ids/id';
import type { CursorPage } from '../../pagination/cursor-page';
import type {
	ApiKeyBound,
	ApiKeyPageRequest,
	ApiKeyRecord,
	ApiKeyStore,
} from '../port/types';

/** How many of the user's keys the fallback reads at a time. */
const READ = 100;

/** Whether a stored `bound` is the one asked for; `null` asks for none. */
function matches(
	stored: ApiKeyBound | undefined,
	bound: ApiKeyBound | null,
): boolean {
	if (bound === null) return stored === undefined;
	return (
		stored !== undefined && stored.type === bound.type && stored.id === bound.id
	);
}

/**
 * Reads the user's keys `READ` at a time and keeps those that match, until the
 * page fills (one key more is read to know whether another page follows).
 */
async function scanUserBound(
	keys: ApiKeyStore,
	userId: Id,
	bound: ApiKeyBound | null,
	{ first, after }: ApiKeyPageRequest,
): Promise<CursorPage<ApiKeyRecord>> {
	const kept: ApiKeyRecord[] = [];
	let cursor = after;

	do {
		const found = await keys.listUserApiKeys(userId, {
			first: READ,
			after: cursor,
		});
		for (const record of found.items) {
			if (matches(record.bound, bound)) kept.push(record);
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
 * One page of a user's keys bound to `bound` (`null`: unbound): the store's
 * `listUserBoundApiKeys` when it has it, else a scan of the user's keys.
 */
export async function listUserBound(
	keys: ApiKeyStore,
	userId: Id,
	bound: ApiKeyBound | null,
	page: ApiKeyPageRequest,
): Promise<CursorPage<ApiKeyRecord>> {
	if (keys.listUserBoundApiKeys !== undefined) {
		return keys.listUserBoundApiKeys(userId, bound, page);
	}
	return scanUserBound(keys, userId, bound, page);
}
