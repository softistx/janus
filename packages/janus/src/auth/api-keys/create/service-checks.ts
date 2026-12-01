/** The checks of `apiKeys.createService` that read only its input and configuration. */

import {
	ApiKeyInvalidError,
	ApiKeyLimitError,
} from '../../../errors/janus-error';
import { isStorable } from '../../../stores/storable';
import type { CreateServiceKeyInput } from '../../types';
import { checkScopes, isBound } from '../shape';
import type { Settings } from './checks';
import { checkLifetime, checkName } from './values';

export const WHERE = 'apiKeys.createService';
export const SYSTEM_WHERE = 'apiKeys.createServiceAsSystem';
const DETAILS_MAX = 4000;

export function limitReached(
	maxActive: number,
	where: string = WHERE,
): ApiKeyLimitError {
	return new ApiKeyLimitError(
		`${where}: the owner already holds ${maxActive} service keys — revoke one first`,
		{ maxActive },
	);
}

export function checkOwner(owner: unknown, where: string = WHERE) {
	if (!isBound(owner)) {
		throw new ApiKeyInvalidError(
			`${where}: owner must be { type, id }, a type of 1 to 64 characters and an id of 1 to 200`,
			{ field: 'owner' },
		);
	}
	return { type: owner.type, id: owner.id };
}

/** A configured lifetime in ms, or `null` for `'never'` when the configuration lists it. */
export function checkServiceLifetime(
	settings: Settings,
	lifetime: unknown,
	where: string = WHERE,
): number | null {
	if (lifetime === 'never') {
		if (settings.never) return null;
		throw new ApiKeyInvalidError(
			`${where}: lifetime "never" is not enabled: list it in apiKeys.lifetimes`,
			{ field: 'lifetime' },
		);
	}
	return checkLifetime(settings, lifetime, where);
}

/** How a service key ends: after a configured lifetime (`null` for never), or at an exact instant. */
export type ServiceExpiry =
	| { readonly lifetimeMs: number | null }
	| { readonly at: Date };

/**
 * The expiry a create or rotate request gives: `lifetime` or `expiresAt`,
 * instead of one another, never both. An instant must be a valid date after
 * `now`; the application owns any window beyond that. `null` when neither is
 * given (a rotation then keeps the old key's expiry; a creation refuses).
 */
export function checkServiceExpiry(
	settings: Settings,
	input:
		| { readonly lifetime?: unknown; readonly expiresAt?: unknown }
		| undefined,
	now: Date,
	where: string = WHERE,
): ServiceExpiry | null {
	const instant = input?.expiresAt ?? undefined;
	const lifetime = input?.lifetime ?? undefined;
	if (instant === undefined) {
		if (lifetime === undefined) return null;
		return { lifetimeMs: checkServiceLifetime(settings, lifetime, where) };
	}
	if (lifetime !== undefined) {
		throw new ApiKeyInvalidError(
			`${where}: give a lifetime or an expiresAt, not both`,
			{ field: 'expiresAt' },
		);
	}
	if (
		!(instant instanceof Date) ||
		Number.isNaN(instant.getTime()) ||
		instant.getTime() <= now.getTime()
	) {
		throw new ApiKeyInvalidError(
			`${where}: expiresAt must be a valid date in the future`,
			{ field: 'expiresAt' },
		);
	}
	return { at: new Date(instant.getTime()) };
}

/** `checkServiceExpiry` for a creation, where neither field is a refusal. */
export function requireServiceExpiry(
	settings: Settings,
	input: Parameters<typeof checkServiceExpiry>[1],
	now: Date,
	where: string = WHERE,
): ServiceExpiry {
	const expiry = checkServiceExpiry(settings, input, now, where);
	if (expiry === null) {
		throw new ApiKeyInvalidError(`${where}: give a lifetime or an expiresAt`, {
			field: 'lifetime',
		});
	}
	return expiry;
}

/** The `expiresAt` a record stores for a checked expiry, from its creation time. */
export function expiryOf(expiry: ServiceExpiry, createdAt: Date): Date | null {
	if ('at' in expiry) return expiry.at;
	return expiry.lifetimeMs === null
		? null
		: new Date(createdAt.getTime() + expiry.lifetimeMs);
}

export function checkDetails(
	details: unknown,
	where: string = WHERE,
): Readonly<Record<string, unknown>> | undefined {
	if (details === undefined) return undefined;
	const refuse = () =>
		new ApiKeyInvalidError(
			`${where}: details must be a plain JSON object of at most ${DETAILS_MAX} characters`,
			{ field: 'details' },
		);
	if (
		typeof details !== 'object' ||
		details === null ||
		Array.isArray(details) ||
		Object.getPrototypeOf(details) !== Object.prototype
	) {
		throw refuse();
	}
	let json: string | undefined;
	try {
		json = JSON.stringify(details);
	} catch {
		throw refuse();
	}
	if (json === undefined || json.length > DETAILS_MAX || !isStorable(json)) {
		throw refuse();
	}
	return JSON.parse(json) as Record<string, unknown>;
}

/** The name, owner, scopes, expiry and details of a service key, checked in that order. */
export function checkServiceInput(
	settings: Settings,
	input: CreateServiceKeyInput<string | number> | undefined,
	now: Date,
	where: string = WHERE,
) {
	const name = checkName(input?.name, where);
	const owner = checkOwner(input?.owner, where);
	const scopes = checkScopes(input?.scopes, where);
	if (scopes === undefined) {
		throw new ApiKeyInvalidError(`${where}: a service key needs scopes`, {
			field: 'scopes',
		});
	}
	const expiry = requireServiceExpiry(settings, input, now, where);
	const details = checkDetails(input?.details, where);
	return { name, owner, scopes, expiry, details };
}
