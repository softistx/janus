import type { OAuthPage, OAuthPageOptions } from './types';

const DEFAULT_LIMIT = 50;
const MAX_LIMIT = 500;

/**
 * The page size a listing uses: `options.limit`, default 50, at most 500.
 * Throws a `TypeError` for a limit that is not a positive integer. Shared by
 * the stores so every implementation answers the same sizes.
 */
export function oauthPageLimit(options?: OAuthPageOptions): number {
	const limit = options?.limit;
	if (limit === undefined) return DEFAULT_LIMIT;
	if (!Number.isInteger(limit) || limit < 1) {
		throw new TypeError('limit must be a positive integer');
	}
	return Math.min(limit, MAX_LIMIT);
}

/** A page of `items` already sorted by id, the ones after `cursor`, `limit` at most. */
export function pageAfter<T>(
	items: readonly T[],
	idOf: (item: T) => string,
	limit: number,
	cursor: string | undefined,
): OAuthPage<T> {
	const rest =
		cursor === undefined ? items : items.filter((one) => idOf(one) > cursor);
	const page = rest.slice(0, limit);
	const last = page.at(-1);
	return {
		items: page,
		nextCursor: rest.length > limit && last !== undefined ? idOf(last) : null,
	};
}
