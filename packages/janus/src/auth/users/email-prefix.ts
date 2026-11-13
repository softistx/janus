import { isStorable } from '../../stores/storable';
import { normalizeEmail } from '../config';

/** What a store is asked for, from the `emailPrefix` a caller wrote. */
export type PrefixFilter =
	| { readonly kind: 'all' }
	| { readonly kind: 'none' }
	| { readonly kind: 'prefix'; readonly loginPrefix: string };

/**
 * The login prefix a store is given, from the `emailPrefix` of a `list` or
 * `count` call.
 *
 * The prefix is normalised with the rule every e-mail is stored under, so the
 * store compares bytes. `undefined`, and a prefix that is empty once
 * normalised, filter nothing. A prefix no store can hold (a NUL, half a
 * surrogate pair) matches no user, and is answered without reaching the store.
 *
 * A bare `TypeError` for a prefix that is not a string: it is written in the
 * application's own code.
 */
export function prefixFilter(
	emailPrefix: unknown,
	where: string,
): PrefixFilter {
	if (emailPrefix === undefined) return { kind: 'all' };
	if (typeof emailPrefix !== 'string') {
		throw new TypeError(`${where}: emailPrefix must be a string, or absent`);
	}

	const loginPrefix = normalizeEmail(emailPrefix);
	if (loginPrefix === '') return { kind: 'all' };
	if (!isStorable(loginPrefix)) return { kind: 'none' };
	return { kind: 'prefix', loginPrefix };
}
