import { isStorable } from '../../stores/storable';
import { foldName } from '../config';

/** What a store is asked for, from the `namePrefix` a caller wrote. */
export type NamePrefixFilter =
	| { readonly kind: 'all' }
	| { readonly kind: 'none' }
	| { readonly kind: 'prefix'; readonly namePrefix: string };

/**
 * The name prefix a store is given, from the `namePrefix` of a `list` or
 * `count` call, folded as a display name is when it is stored. `undefined`,
 * and a prefix that is blank once folded, filter nothing. A prefix no store
 * can hold matches no user, and is answered without reaching the store.
 *
 * A bare `TypeError` for a prefix that is not a string.
 */
export function namePrefixFilter(
	namePrefix: unknown,
	where: string,
): NamePrefixFilter {
	if (namePrefix === undefined) return { kind: 'all' };
	if (typeof namePrefix !== 'string') {
		throw new TypeError(`${where}: namePrefix must be a string, or absent`);
	}
	const folded = foldName(namePrefix);
	if (folded === '') return { kind: 'all' };
	if (!isStorable(folded)) return { kind: 'none' };
	return { kind: 'prefix', namePrefix: folded };
}
