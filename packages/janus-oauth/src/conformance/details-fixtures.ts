/**
 * The authorization details the round-trip cases write: awkward on purpose
 * (RFC 9396), built fresh at each call so a case may mutate what it read.
 */

import type { OAuthAuthorizationDetail } from '../server/authorization-details/types';
import { equal, ok } from './assert';

/**
 * Two details whose keys defeat a naive store: `$x` and `a.b` collide with a
 * database's field rules, `__proto__` is an own key (from `JSON.parse`, never
 * a literal), the key order is not the canonical one, and the values are
 * unicode, fractions, nested arrays and an empty object. Numbers stay inside
 * the safe range, as a parsed detail's do.
 */
export function awkwardDetails(): OAuthAuthorizationDetail[] {
	return JSON.parse(`[
		{"type":"payment","locations":["https://api.example.com/mcp"],
		 "z":1,"$x":"v","a.b":{"__proto__":"p","uni":"Ｒ ÿ 💳 \\u0000"},
		 "amount":0.1,"small":1e-7,"big":9007199254740991,
		 "nested":[[1,[2,null]],[],{"k":[true,false]}],"empty":{},"a":2},
		{"type":"file","actions":["read","write"],"identifier":"/ä/b"}
	]`) as OAuthAuthorizationDetail[];
}

/** A narrower list than `awkwardDetails`: its second detail only. */
export function narrowerDetails(): OAuthAuthorizationDetail[] {
	return awkwardDetails().slice(1);
}

/** Changes, in place, everything of `details` a caller can reach: a store that shares it with the caller shows the change. */
export function scribble(details: readonly OAuthAuthorizationDetail[]): void {
	const list = details as OAuthAuthorizationDetail[];
	const first = list[0] as Record<string, unknown> | undefined;
	if (first !== undefined) {
		Object.assign(first, { type: 'tampered', added: true });
		const nested = Reflect.get(first, 'nested') as unknown[] | undefined;
		nested?.push('tampered');
	}
	list.push({ type: 'tampered' });
}

/** Fails unless `record` has no `authorizationDetails` key at all: absent, never `undefined`, `null` or `[]`. */
export function lacksDetails(
	record: object | null | undefined,
	what: string,
): void {
	ok(
		record !== null &&
			record !== undefined &&
			!('authorizationDetails' in record),
		`${what}: expected no authorizationDetails key`,
	);
}

/** Fails unless `record` answers `details` as written, and a mutation of the answer does not reach the store (`read` again). */
export async function keepsDetails(
	read: () => Promise<{
		readonly authorizationDetails?: readonly OAuthAuthorizationDetail[];
	} | null>,
	details: readonly OAuthAuthorizationDetail[],
	what: string,
): Promise<void> {
	const first = await read();
	equal(first?.authorizationDetails, details, `${what}: as written`);
	if (first?.authorizationDetails !== undefined) {
		scribble(first.authorizationDetails);
	}
	equal(
		(await read())?.authorizationDetails,
		details,
		`${what}: a mutation of the answer reached the store`,
	);
}
