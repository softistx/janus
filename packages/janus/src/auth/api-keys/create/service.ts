/** `apiKeys.createService`: a key that belongs to an object, not to its creator. */

import { ApiKeyInvalidError, ApiKeyRefusedError } from '../../../errors/janus-error';
import { mintId } from '../../../ids/id';
import type { Context } from '../../context';
import type { ApiKeyStore } from '../../port/types';
import { hashSecret, mintSecret } from '../../secrets';
import type {
	ApiKey,
	CreatedApiKey,
	CreateServiceKeyInput,
	Principal,
	SystemPrincipal,
} from '../../types';
import { countOwnedStanding } from '../owned';
import { boundMethods } from '../shape';
import { toApiKey } from '../to-api-key';
import { apiKeyToken } from '../token';
import { settleInsert } from './after-insert';
import {
	assertFreshCreator,
	checkCreatorStands,
	loadCreator,
	type Settings,
} from './checks';
import {
	checkServiceInput,
	expiryOf,
	limitReached,
	SYSTEM_WHERE,
	WHERE,
} from './service-checks';

type Current = Principal<{ readonly id: string; readonly type: string }>;

/** The user type `service.authorize` is told for a system caller: it is no user of the store. */
export const SYSTEM_USER_TYPE = 'system';

/** Who makes the key: a member in session, or a server-side caller. */
interface Creator {
	/** Before any check or write: a fresh session, or a valid actor. */
	readonly assert: () => void;
	/** The `authorize` request's user, read again where it is a member. */
	readonly load: () => Promise<{ readonly id: string; readonly type: string }>;
	readonly system: boolean;
	/** After the insert: the creator still stands. */
	readonly stands: (userId: string) => Promise<void>;
}

export async function createServiceKey(
	context: Context,
	settings: Settings,
	keys: ApiKeyStore,
	current: Current,
	input: CreateServiceKeyInput<string | number>,
): Promise<CreatedApiKey<ApiKey>> {
	return insertServiceKey(context, settings, keys, input, {
		assert: () => assertFreshCreator(context, settings, current, WHERE),
		load: () => loadCreator(context, settings, current, WHERE),
		system: false,
		stands: (userId) => checkCreatorStands(context, current, userId, WHERE),
	});
}

/** `apiKeys.createServiceAsSystem`: the same checks and limits, no member, no session. */
export async function createServiceKeyAsSystem(
	context: Context,
	settings: Settings,
	keys: ApiKeyStore,
	system: SystemPrincipal,
	input: CreateServiceKeyInput<string | number>,
): Promise<CreatedApiKey<ApiKey>> {
	const actor: unknown = system?.actor;
	return insertServiceKey(context, settings, keys, input, {
		assert: () => {
			if (typeof actor !== 'string' || actor.length < 1 || actor.length > 200) {
				throw new ApiKeyInvalidError(
					`${SYSTEM_WHERE}: system.actor must be a string of 1 to 200 characters naming the caller`,
					{ field: 'actor' },
				);
			}
		},
		load: async () => ({ id: `${actor}`, type: SYSTEM_USER_TYPE }),
		system: true,
		stands: async () => {},
	});
}

async function insertServiceKey(
	context: Context,
	settings: Settings,
	keys: ApiKeyStore,
	input: CreateServiceKeyInput<string | number>,
	creator: Creator,
): Promise<CreatedApiKey<ApiKey>> {
	const service = settings.service;
	if (service === null) {
		throw new TypeError(`${WHERE} needs janus({ apiKeys: { service } })`);
	}
	const { clock } = context;
	creator.assert();

	const { name, owner, scopes, expiry, details } = checkServiceInput(
		settings,
		input,
		clock.now(),
	);
	// A store without `bound` would drop the owner: a wiring fault, before any write.
	boundMethods(keys, WHERE);

	const user = await creator.load();
	if (
		!(await service.authorize({
			user: { id: user.id, type: user.type },
			owner,
			scopes,
			...(creator.system ? { system: true as const } : {}),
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
		expiresAt: expiryOf(expiry, createdAt),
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
			await creator.stands(user.id);
		})(),
		'a service key',
	);

	return {
		apiKey: toApiKey(settings.prefix, record),
		token: apiKeyToken(settings.prefix, id, secret),
	};
}
