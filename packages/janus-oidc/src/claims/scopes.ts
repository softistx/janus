/** Which claims a scope releases (OpenID Connect Core §5.4), and the filter that applies it. */

export const STANDARD_SCOPE_CLAIMS: Readonly<
	Record<string, readonly string[]>
> = {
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
	'azp',
];

/** The standard table with the application's own scopes added (theirs win for a scope both name). */
export function mergedScopeClaims(
	own: Readonly<Record<string, readonly string[]>> | undefined,
): Readonly<Record<string, readonly string[]>> {
	return { ...STANDARD_SCOPE_CLAIMS, ...own };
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
