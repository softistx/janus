/** `apiKeys.createService`: a key that belongs to an object, not to its creator. */

import {
	ApiKeyInvalidError,
	ApiKeyLimitError,
	ApiKeyRefusedError,
} from '../../../errors/janus-error';
import { mintId } from '../../../ids/id';
import { isStorable } from '../../../stores/storable';
import type { Context } from '../../context';
import type { ApiKeyStore } from '../../port/types';
import { hashSecret, mintSecret } from '../../secrets';
import type {
	ApiKey,
	CreatedApiKey,
	CreateServiceKeyInput,
	Principal,
} from '../../types';
import { countOwnedStanding } from '../owned';
import { boundMethods, checkScopes, isBound } from '../shape';
import { toApiKey } from '../to-api-key';
import { apiKeyToken } from '../token';
import {
	assertFreshCreator,
	checkCreatorStands,
	checkLifetime,
	checkName,
	loadCreator,
	type Settings,
} from './checks';

export const WHERE = 'apiKeys.createService';
const DETAILS_MAX = 4000;

type Current = Principal<{ readonly id: string; readonly type: string }>;

export async function createServiceKey(
	context: Context,
	settings: Settings,
	keys: ApiKeyStore,
	current: Current,
	input: CreateServiceKeyInput<string | number>,
): Promise<CreatedApiKey<ApiKey>> {
	const service = settings.service;
	if (service === null) {
		throw new TypeError(`${WHERE} needs janus({ apiKeys: { service } })`);
	}
	const { clock } = context;
	assertFreshCreator(context, settings, current, WHERE);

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
	// A store without `bound` would drop the owner: a wiring fault, before any write.
	boundMethods(keys, WHERE);

	const user = await loadCreator(context, settings, current, WHERE);
	if (
		!(await service.authorize({
			user: { id: user.id, type: user.type },
			owner,
			scopes,
		}))
	) {
		throw new ApiKeyRefusedError(
			`${WHERE}: the application refused this service key`,
			{ userId: user.id },
		);
	}
	if (
		(await countOwnedStanding(
			keys,
			owner,
			clock.now(),
			service.maxActive,
			WHERE,
		)) >= service.maxActive
	) {
		throw limitReached(service.maxActive);
	}

	const secret = mintSecret();
	const id = mintId();
	const createdAt = clock.now();
	const record = {
		id,
		userId: null,
		name,
		secretHash: hashSecret(secret),
		createdAt,
		expiresAt:
			lifetimeMs === null ? null : new Date(createdAt.getTime() + lifetimeMs),
		lastUsedAt: null,
		revokedAt: null,
		scopes,
		bound: owner,
		...(details === undefined ? {} : { details }),
	};
	await keys.insertApiKey(record);

	// The count after the insert is the race guard, as for a user's key; the
	// creator must still stand too, or the key is not theirs to have made.
	const [after] = await Promise.allSettled([
		(async () => {
			const standing = await countOwnedStanding(
				keys,
				owner,
				clock.now(),
				service.maxActive + 1,
				WHERE,
			);
			if (standing > service.maxActive) throw limitReached(service.maxActive);
			await checkCreatorStands(context, current, user.id, WHERE);
		})(),
	]);
	if (after.status === 'rejected') {
		const [revoked] = await Promise.allSettled([
			keys.revokeApiKey(id, clock.now()),
		]);
		if (revoked.status === 'rejected') {
			process.emitWarning(
				`janus: a service key could not be revoked after its creation failed: ${
					revoked.reason instanceof Error
						? revoked.reason.name
						: typeof revoked.reason
				}`,
				{ code: 'JANUS_API_KEY_REVOKE_FAILED' },
			);
		}
		throw after.reason;
	}

	return {
		apiKey: toApiKey(settings.prefix, record),
		token: apiKeyToken(settings.prefix, id, secret),
	};
}

function limitReached(maxActive: number): ApiKeyLimitError {
	return new ApiKeyLimitError(
		`${WHERE}: the owner already holds ${maxActive} service keys — revoke one first`,
		{ maxActive },
	);
}

function checkOwner(owner: unknown) {
	if (!isBound(owner)) {
		throw new ApiKeyInvalidError(
			`${WHERE}: owner must be { type, id }, a type of 1 to 64 characters and an id of 1 to 200`,
			{ field: 'owner' },
		);
	}
	return { type: owner.type, id: owner.id };
}

/** A configured lifetime in ms, or `null` for `'never'` when the configuration lists it. */
function checkServiceLifetime(
	settings: Settings,
	lifetime: unknown,
): number | null {
	if (lifetime === 'never') {
		if (settings.never) return null;
		throw new ApiKeyInvalidError(
			`${WHERE}: lifetime "never" is not enabled: list it in apiKeys.lifetimes`,
			{ field: 'lifetime' },
		);
	}
	return checkLifetime(settings, lifetime);
}

function checkDetails(
	details: unknown,
): Readonly<Record<string, unknown>> | undefined {
	if (details === undefined) return undefined;
	const refuse = () =>
		new ApiKeyInvalidError(
			`${WHERE}: details must be a plain JSON object of at most ${DETAILS_MAX} characters`,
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
