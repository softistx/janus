/** The object a grant is bound to: its shape, and the store capability that keeps it. */

import type { OAuthBound, OAuthGrantRecord } from '../store/types';
import type { ServerContext } from './options';

const TYPE_MAX = 64;
const ID_MAX = 200;

/** Whether every store can keep this string: no NUL, no lone surrogate (as `@softistx/janus` checks a key's `bound`). */
const storable = (value: string) =>
	!value.includes('\u0000') && value.isWellFormed();

/** Whether `value` is an object a grant can be bound to: a `type` and an `id`, both within their lengths. */
export function isOAuthBound(value: unknown): value is OAuthBound {
	if (typeof value !== 'object' || value === null) return false;
	const { type, id } = value as Record<string, unknown>;
	return (
		typeof type === 'string' &&
		type.length >= 1 &&
		type.length <= TYPE_MAX &&
		storable(type) &&
		typeof id === 'string' &&
		id.length >= 1 &&
		id.length <= ID_MAX &&
		storable(id)
	);
}

/** The bound object as stored — only its `type` and `id` — or `undefined` for none; a `TypeError` for a bad shape. */
export function checkBound(
	bound: unknown,
	where: string,
): OAuthBound | undefined {
	if (bound === undefined || bound === null) return undefined;
	if (!isOAuthBound(bound)) {
		throw new TypeError(
			`${where}: bound must be { type, id }, a type of 1 to ${TYPE_MAX} characters and an id of 1 to ${ID_MAX}`,
		);
	}
	return { type: bound.type, id: bound.id };
}

/** The store's `listBoundGrants`, or a `TypeError`: a store without it would drop what binds a grant. */
export function boundLister(ctx: ServerContext, where: string) {
	const { listBoundGrants } = ctx.store;
	if (listBoundGrants === undefined) {
		throw new TypeError(
			`${where}: the store does not implement listBoundGrants, so it cannot keep a grant's bound object`,
		);
	}
	return listBoundGrants.bind(ctx.store);
}

/** Whether two bound objects (or none) are the same object. */
export const sameBound = (
	a: OAuthBound | undefined | null,
	b: OAuthBound | undefined | null,
): boolean =>
	a === b ||
	(a !== undefined &&
		a !== null &&
		b !== undefined &&
		b !== null &&
		a.type === b.type &&
		a.id === b.id);

/** A grant's bound object as a view answers it: `null` for none. */
export const boundOf = (grant: OAuthGrantRecord): OAuthBound | null =>
	grant.bound === undefined
		? null
		: { type: grant.bound.type, id: grant.bound.id };
