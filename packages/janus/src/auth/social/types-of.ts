/** Which user type a social call is for. */

import type { ResolvedType } from '../config';
import type { Context } from '../context';

/** The user types that configure `social`, in declaration order. */
export function socialTypes(context: Context): ResolvedType[] {
	return [...context.config.types.values()].filter(
		(type) => type.social !== null,
	);
}

/**
 * The type `social.start` is for: the one named, or the only one with
 * `social`. Both mistakes are the application's, never a request's, and a bare
 * `TypeError`.
 */
export function startType(
	context: Context,
	named: unknown,
	where: string,
): ResolvedType {
	if (named === undefined) {
		const [only, ...others] = socialTypes(context);
		if (only === undefined || others.length > 0) {
			throw new TypeError(
				`${where}: several user types configure social — say which one with type`,
			);
		}
		return only;
	}
	const type =
		typeof named === 'string' ? context.config.types.get(named) : undefined;
	if (type?.social == null) {
		throw new TypeError(
			`${where}: type must name a user type that configures social`,
		);
	}
	return type;
}
