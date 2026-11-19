/** `apiKeys.createService`: a key that belongs to an object, not to its creator. */

import {
	ApiKeyInvalidError,
	ApiKeyRefusedError,
} from '../../../errors/janus-error';
import { mintId } from '../../../ids/id';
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
import { boundMethods, checkScopes } from '../shape';
import { toApiKey } from '../to-api-key';
import { apiKeyToken } from '../token';
import { settleInsert } from './after-insert';
import {
	assertFreshCreator,
	checkCreatorStands,
	checkName,
	loadCreator,
	type Settings,
} from './checks';
import {
	checkDetails,
	checkOwner,
	checkServiceLifetime,
	limitReached,
	WHERE,
} from './service-checks';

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
	await settleInsert(
		keys,
		clock,
		id,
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
		'a service key',
	);

	return {
		apiKey: toApiKey(settings.prefix, record),
		token: apiKeyToken(settings.prefix, id, secret),
	};
}
