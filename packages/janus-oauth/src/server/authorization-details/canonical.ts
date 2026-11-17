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

/**
 * The canonical JSON text of a value (keys sorted by code unit, no
 * whitespace). A number that is not finite, or whose magnitude is past
 * `Number.MAX_SAFE_INTEGER`, has no faithful text (`JSON.stringify` would
 * write `null` or lose digits, so distinct details would compare equal): it
 * is a `TypeError`.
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
	if (value === null || typeof value !== 'object') {
		return JSON.stringify(value) ?? 'null';
	}
	if (isList(value)) {
		return `[${value.map((item) => canonicalJson(item)).join(',')}]`;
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
