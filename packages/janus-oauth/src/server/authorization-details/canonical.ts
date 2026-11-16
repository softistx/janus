/**
 * The canonical form of an authorization detail: its JSON with the keys
 * sorted at every depth and the arrays kept in order. Two details are the
 * same when their canonical forms are, so a reordered or re-spaced copy never
 * passes a subset check as something it is not.
 */

import type { OAuthAuthorizationDetail, OAuthJsonValue } from './types';

/** The canonical JSON text of a value (keys sorted by code unit, no whitespace). */
export function canonicalJson(value: OAuthJsonValue | undefined): string {
	if (value === null || typeof value !== 'object') {
		return JSON.stringify(value) ?? 'null';
	}
	if (Array.isArray(value)) {
		return `[${value.map((item) => canonicalJson(item)).join(',')}]`;
	}
	const record = value as { readonly [key: string]: OAuthJsonValue };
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
	return canonicalJson(detail as { readonly [key: string]: OAuthJsonValue });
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
