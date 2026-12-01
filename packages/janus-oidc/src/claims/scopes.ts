/** Which claims a scope releases (OpenID Connect Core §5.4), and the filter that applies it. */

import type { OidcProviderOptions, OidcScopeClaims } from '../types';

const STANDARD: Record<string, readonly string[]> = {
	profile: [
		'name',
		'family_name',
		'given_name',
		'middle_name',
		'nickname',
		'preferred_username',
		'profile',
		'picture',
		'website',
		'gender',
		'birthdate',
		'zoneinfo',
		'locale',
		'updated_at',
	],
	email: ['email', 'email_verified'],
	address: ['address'],
	phone: ['phone_number', 'phone_number_verified'],
};

for (const names of Object.values(STANDARD)) Object.freeze(names);

/** The standard scopes and the claims each releases; frozen, so no consumer can change it. */
export const STANDARD_SCOPE_CLAIMS: Readonly<
	Record<string, readonly string[]>
> = Object.freeze(STANDARD);

/** Claims the provider writes itself: a `claims` function can never set them. */
export const RESERVED_CLAIMS: readonly string[] = [
	'iss',
	'sub',
	'aud',
	'exp',
	'iat',
	'nbf',
	'jti',
	'auth_time',
	'nonce',
	'at_hash',
	'c_hash',
	'amr',
	'acr',
	'sid',
	'azp',
];

/** Each issuer's table: the standard scopes with the application's own, read for one request. */
export type ScopeClaimsOf = (issuer: string) => Promise<OidcScopeClaims>;

/** A `TypeError` unless every scope lists claim names. */
function checkedTable(
	table: Readonly<Record<string, readonly string[]>> | undefined,
): void {
	for (const [scope, names] of Object.entries(table ?? {})) {
		if (!Array.isArray(names) || names.some((n) => typeof n !== 'string')) {
			throw new TypeError(
				`createOidcProvider: scopeClaims.${scope} must be a list of claim names`,
			);
		}
	}
}

/**
 * The `scopeClaims` option as one function of the issuer. A static table is
 * checked once, at wiring; a function's answer is checked each time it is read.
 */
export function scopeClaimsOf(
	option: OidcProviderOptions['scopeClaims'],
): ScopeClaimsOf {
	if (typeof option === 'function') {
		return async (issuer) => {
			const own = await option({ issuer });
			if (typeof own !== 'object' || own === null || Array.isArray(own)) {
				throw new TypeError(
					'createOidcProvider: scopeClaims must return a table of claim names per scope',
				);
			}
			checkedTable(own);
			return mergedScopeClaims(own);
		};
	}
	checkedTable(option);
	const merged = mergedScopeClaims(option);
	return async () => merged;
}

/**
 * The standard table with the application's own claims added: for a scope both
 * name, the lists are joined (standard claims first, no duplicate).
 */
export function mergedScopeClaims(
	own: Readonly<Record<string, readonly string[]>> | undefined,
): Readonly<Record<string, readonly string[]>> {
	const merged: Record<string, readonly string[]> = {
		...STANDARD_SCOPE_CLAIMS,
	};
	for (const [scope, names] of Object.entries(own ?? {})) {
		merged[scope] = [...new Set([...(merged[scope] ?? []), ...names])];
	}
	return merged;
}

/** Every claim name any scope releases, sorted. */
export function releasableClaims(
	table: Readonly<Record<string, readonly string[]>>,
): string[] {
	return [...new Set(Object.values(table).flat())]
		.filter((name) => !RESERVED_CLAIMS.includes(name))
		.sort();
}

/**
 * The claims the granted scopes release: a claim no scope names, a reserved
 * one and an `undefined` are dropped, so `claims` can return everything it
 * knows.
 */
export function releasedClaims(
	claims: Readonly<Record<string, unknown>>,
	scopes: readonly string[],
	table: Readonly<Record<string, readonly string[]>>,
): Record<string, unknown> {
	const allowed = new Set(scopes.flatMap((scope) => table[scope] ?? []));
	const out: Record<string, unknown> = {};
	for (const [name, value] of Object.entries(claims)) {
		if (
			allowed.has(name) &&
			!RESERVED_CLAIMS.includes(name) &&
			value !== undefined
		) {
			out[name] = value;
		}
	}
	return out;
}
