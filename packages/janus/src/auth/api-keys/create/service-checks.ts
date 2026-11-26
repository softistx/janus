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

export function checkOwner(owner: unknown) {
	if (!isBound(owner)) {
		throw new ApiKeyInvalidError(
			`${WHERE}: owner must be { type, id }, a type of 1 to 64 characters and an id of 1 to 200`,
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

/** The name, owner, scopes, lifetime and details of a service key, checked in that order. */
export function checkServiceInput(
	settings: Settings,
	input: CreateServiceKeyInput<string | number> | undefined,
) {
	const name = checkName(input?.name);
	const owner = checkOwner(input?.owner);
	const scopes = checkScopes(input?.scopes, WHERE);
	if (scopes === undefined) {
		throw new ApiKeyInvalidError(`${WHERE}: a service key needs scopes`, {
			field: 'scopes',
		});
	}
	const lifetimeMs = checkServiceLifetime(settings, input?.lifetime);
	const details = checkDetails(input?.details);
	return { name, owner, scopes, lifetimeMs, details };
}
