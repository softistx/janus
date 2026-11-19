/**
 * The answers of the API key resolvers — a core key as the plain object the
 * schema's fields read — and the arguments checked here, before `authorize`
 * or a store is asked.
 */

import { type ApiKey, JanusError } from '@softistx/janus';
import { GraphQLError } from 'graphql';
import { badInput } from '../bad-input';
import { janusGraphQLError } from '../errors';
import type { ApiKeyLifetimes, ApiKeyOut } from './types';

const iso = (date: Date | null): string | null =>
	date === null ? null : date.toISOString();

/** A key as the schema reads it; `status` from `now`, the request's clock. */
export function apiKeyOut(key: ApiKey, now: number): ApiKeyOut {
	const { userId, expiresAt } = key;
	// The schema lists a user's own keys, which always have both; a service
	// key (no user, maybe no expiry) is never listed here.
	if (userId === null || expiresAt === null) {
		throw new TypeError('apiKeyOut: a service key is not a user key');
	}
	return {
		id: key.id,
		userId,
		name: key.name,
		prefix: key.hint,
		scopes: key.scopes,
		bound: key.bound,
		status:
			key.revokedAt !== null
				? 'REVOKED'
				: expiresAt.getTime() <= now
					? 'EXPIRED'
					: 'ACTIVE',
		createdAt: key.createdAt.toISOString(),
		expiresAt: expiresAt.toISOString(),
		lastUsedAt: iso(key.lastUsedAt),
		revokedAt: iso(key.revokedAt),
	};
}

/**
 * The longest each argument may be. They mirror `@softistx/janus`'s own
 * bounds — a name of 100 characters once trimmed, 32 scopes of 100
 * characters, a bound id of 200 — held here so an oversized argument is
 * refused before `authorize` or a store is asked; resolvers.create.spec.ts
 * shows the core keeps a key at each maximum.
 */
export const API_KEY_LIMITS = {
	name: 100,
	scopes: 32,
	scope: 100,
	boundTo: 200,
} as const;

/** Refuses a `name` over its maximum once trimmed, and `scopes` too many or too long. */
export function boundedCreate(
	name: string,
	scopes: readonly string[] | null | undefined,
): void {
	if (name.trim().length > API_KEY_LIMITS.name) {
		throw badInput(
			`name must be at most ${API_KEY_LIMITS.name} characters`,
			'name',
		);
	}
	if (scopes == null) return;
	if (scopes.length > API_KEY_LIMITS.scopes) {
		throw badInput(
			`scopes must hold at most ${API_KEY_LIMITS.scopes} scopes`,
			'scopes',
		);
	}
	if (scopes.some((scope) => scope.length > API_KEY_LIMITS.scope)) {
		throw badInput(
			`each scope must be at most ${API_KEY_LIMITS.scope} characters`,
			'scopes',
		);
	}
}

/** The `boundTo` argument: absent (`null`), or 1 to 200 characters. */
export function boundToOf(boundTo: string | null | undefined): string | null {
	if (boundTo == null) return null;
	if (boundTo.length === 0 || boundTo.length > API_KEY_LIMITS.boundTo) {
		throw badInput(
			`boundTo must be 1 to ${API_KEY_LIMITS.boundTo} characters`,
			'boundTo',
		);
	}
	return boundTo;
}

/** The `lifetimeDays` argument: the default when absent, else one of the choices. */
export function lifetimeOf(
	lifetimes: ApiKeyLifetimes,
	lifetimeDays: number | null | undefined,
): number {
	if (lifetimeDays == null) return lifetimes.default;
	if (!lifetimes.days.includes(lifetimeDays)) {
		throw badInput(
			`lifetimeDays must be one of ${lifetimes.days.join(', ')}`,
			'lifetimeDays',
		);
	}
	return lifetimeDays;
}

/** Refuses, at wiring, lifetimes that no key could be created with. */
export function checkedLifetimes(
	lifetimes: ApiKeyLifetimes | undefined,
): ApiKeyLifetimes {
	const at = 'apiKeysResolvers(): lifetimes';
	if (
		lifetimes === undefined ||
		!Array.isArray(lifetimes.days) ||
		lifetimes.days.length === 0
	) {
		throw new TypeError(
			`${at} must list at least one lifetime in days — for example { days: [30, 90, 365], default: 90 }`,
		);
	}
	for (const days of lifetimes.days) {
		if (!Number.isSafeInteger(days) || days < 1) {
			throw new TypeError(`${at}.days must be positive whole numbers of days`);
		}
	}
	if (!lifetimes.days.includes(lifetimes.default)) {
		throw new TypeError(`${at}.default must be one of lifetimes.days`);
	}
	const [first, ...rest] = lifetimes.days;
	return { days: [first, ...rest], default: lifetimes.default };
}

/**
 * A refusal of `apiKeys.create`, as the schema answers it. The core names the
 * lifetime `lifetime`; the schema's argument is `lifetimeDays`, so a lifetime
 * `lifetimes.days` offers but `janus({ apiKeys: { lifetimes } })` does not
 * points at the argument the caller sent.
 */
export function createRefused(error: unknown): never {
	if (!(error instanceof JanusError)) throw error;
	const answered = janusGraphQLError(error);
	if (error.code !== 'API_KEY_INVALID' || error.field !== 'lifetime') {
		throw answered;
	}
	throw new GraphQLError(answered.message, {
		extensions: { ...answered.extensions, field: 'lifetimeDays' },
	});
}
