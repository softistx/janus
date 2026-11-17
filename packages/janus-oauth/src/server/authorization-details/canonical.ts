/**
 * The canonical form of an authorization detail: its JSON with the keys
 * sorted at every depth and the arrays kept in order. Two details are the
 * same when their canonical forms are, so a reordered or re-spaced copy never
 * passes a subset check as something it is not.
 */

import type { OAuthAuthorizationDetail, OAuthJsonValue } from './types';

type Member = OAuthJsonValue | undefined;

const isList = (value: object): value is readonly Member[] =>
	Array.isArray(value);

/** The refusal of a value that is not JSON: names its type, never the value. */
function notJson(what: string): TypeError {
	return new TypeError(
		`an authorization detail holds a value that is not JSON (${what})`,
	);
}

/** Whether `value` is a plain object (or has no prototype), the only object that is JSON. */
function isPlainObject(value: object): boolean {
	const proto = Object.getPrototypeOf(value);
	return proto === Object.prototype || proto === null;
}

/**
 * The canonical JSON text of a value (keys sorted by code unit, no
 * whitespace). A number that is not finite, or whose magnitude is past
 * `Number.MAX_SAFE_INTEGER`, has no faithful text (`JSON.stringify` would
 * write `null` or lose digits, so distinct details would compare equal): it
 * is a `TypeError`. So is any other value that is not JSON (a `Date`, a
 * function, a `Map`, a `Set`, a bigint, a symbol, an `undefined` in a list, a
 * class instance), and the message names its type.
 */
export function canonicalJson(
	value: Member | { readonly [key: string]: Member },
): string {
	if (typeof value === 'number') {
		if (!Number.isFinite(value) || Math.abs(value) > Number.MAX_SAFE_INTEGER) {
			throw new TypeError(
				'an authorization detail holds a number outside the safe range',
			);
		}
	}
	if (value === null) return 'null';
	if (typeof value === 'string' || typeof value === 'boolean') {
		return JSON.stringify(value);
	}
	if (typeof value === 'number') return JSON.stringify(value);
	if (typeof value !== 'object') {
		throw notJson(`type ${typeof value}`);
	}
	if (isList(value)) {
		return `[${value.map((item) => canonicalJson(item)).join(',')}]`;
	}
	if (!isPlainObject(value)) {
		throw notJson(`type ${value.constructor?.name ?? 'object'}`);
	}
	const record = value;
	const members = Object.keys(record)
		.sort()
		.flatMap((key) => {
			const member = record[key];
			// A key whose value is `undefined` is not JSON: it is absent.
			return member === undefined
				? []
				: [`${JSON.stringify(key)}:${canonicalJson(member)}`];
		});
	return `{${members.join(',')}}`;
}

/** The canonical form of one detail. */
export function canonicalDetail(detail: OAuthAuthorizationDetail): string {
	return canonicalJson(detail);
}

/** `details` without the repeats (compared canonically), in their own order. */
export function uniqueDetails(
	details: readonly OAuthAuthorizationDetail[],
): OAuthAuthorizationDetail[] {
	const seen = new Set<string>();
	return details.filter((detail) => {
		const form = canonicalDetail(detail);
		if (seen.has(form)) return false;
		seen.add(form);
		return true;
	});
}

/** Whether every detail of `subset` is one of `of`, compared canonically. */
export function isDetailSubset(
	subset: readonly OAuthAuthorizationDetail[],
	of: readonly OAuthAuthorizationDetail[],
): boolean {
	const held = new Set(of.map(canonicalDetail));
	return subset.every((detail) => held.has(canonicalDetail(detail)));
}

/**
 * The canonical JSON text of a list of authorization details, the form a store
 * that keeps them as one string writes (see `canonicalJson` for what throws).
 */
export function canonicalAuthorizationDetails(
	details: readonly OAuthAuthorizationDetail[],
): string {
	return canonicalJson(details as readonly OAuthJsonValue[]);
}
