import type { CursorPage } from '../../../../pagination/cursor-page';
import type {
	ApiKeyBound,
	ApiKeyId,
	ApiKeyPageRequest,
	ApiKeyRecord,
} from '../../types';
import { copy } from '../copy';

export function sameBound(
	stored: ApiKeyBound | undefined,
	bound: ApiKeyBound,
): boolean {
	return (
		stored !== undefined && stored.type === bound.type && stored.id === bound.id
	);
}

/** One page of the keys that match, in id order — a Map keeps insertion order, not id order. */
export function pageWhere(
	byId: Map<ApiKeyId, ApiKeyRecord>,
	{ first, after }: ApiKeyPageRequest,
	matches: (stored: ApiKeyRecord) => boolean,
): CursorPage<ApiKeyRecord> {
	const ids = [...byId.values()]
		.filter(matches)
		.map((key) => key.id)
		.filter((id) => after === null || id > after)
		.sort();
	const pageIds = ids.slice(0, first);
	const last = pageIds.at(-1);

	return {
		items: pageIds.map((id) => copy(byId.get(id) as ApiKeyRecord)),
		nextCursor: ids.length > first && last !== undefined ? last : null,
	};
}

export function deleteWhere(
	byId: Map<ApiKeyId, ApiKeyRecord>,
	matches: (stored: ApiKeyRecord) => boolean,
): number {
	let deleted = 0;

	for (const [id, stored] of byId) {
		if (matches(stored)) {
			byId.delete(id);
			deleted += 1;
		}
	}

	return deleted;
}
