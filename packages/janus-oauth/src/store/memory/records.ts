import type { OAuthAccessTokenRecord } from '../types';

const HASH = /^[0-9a-f]{64}$/;

/** The hash checked: a store of this package never holds a secret, so a plain code or token is a bug at the caller. */
export function hashed(value: string, what: string): void {
	if (!HASH.test(value)) {
		throw new TypeError(
			`${what} is not a sha256 hex hash — a store holds hashes, never a code or a token (hashOAuthSecret)`,
		);
	}
}

/** A record copied (its authorization details deeply), so a caller cannot reach the store by mutating what it passed or got back. */
export function copy<T extends object>(record: T): T {
	const out: Record<string, unknown> = {};
	for (const [key, value] of Object.entries(record)) {
		out[key] =
			value instanceof Date
				? new Date(value.getTime())
				: key === 'authorizationDetails' && value !== undefined
					? structuredClone(value)
					: Array.isArray(value)
						? [...value]
						: value;
	}
	return out as T;
}

export const copyOrNull = <T extends object>(
	record: T | undefined,
): T | null => (record === undefined ? null : copy(record));

/** An access token copied, its actor with it. */
export function copyAccess(
	token: OAuthAccessTokenRecord,
): OAuthAccessTokenRecord {
	const { actor, ...rest } = token;
	return actor === undefined
		? copy(rest)
		: { ...copy(rest), actor: { ...actor } };
}
