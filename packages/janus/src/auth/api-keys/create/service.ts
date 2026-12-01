/** `apiKeys.createService`: a key that belongs to an object, not to its creator. */

import {
	ApiKeyInvalidError,
	ApiKeyRefusedError,
} from '../../../errors/janus-error';
import { mintId } from '../../../ids/id';
import type { Context } from '../../context';
import type { ApiKeyStore } from '../../port/types';
import type { ApiKeyBound } from '../../port/types/api-keys';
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
type Input = CreateServiceKeyInput<string | number>;
type Service = NonNullable<Settings['service']>;

/** Who makes the key: a member in session, or a server-side caller. */
interface Creator {
	/** The call's name, in every refusal's message. */
	readonly where: string;
	/** Before any check or write: a fresh session, or a valid actor. */
	readonly assert: () => void;
	/** Asks the application's hook; throws `ApiKeyRefusedError` on `false`. */
	readonly authorize: (
		service: Service,
		owner: ApiKeyBound,
		scopes: readonly string[],
	) => Promise<void>;
	/** After the insert: the creator still stands (a member's session, not a system's). */
	readonly stands: () => Promise<void>;
}

export async function createServiceKey(
	context: Context,
	settings: Settings,
	keys: ApiKeyStore,
	current: Current,
	input: Input,
): Promise<CreatedApiKey<ApiKey>> {
	let userId = '';
	return insertServiceKey(context, settings, keys, input, {
		where: WHERE,
		assert: () => assertFreshCreator(context, settings, current, WHERE),
		authorize: async (service, owner, scopes) => {
			const user = await loadCreator(context, settings, current, WHERE);
			userId = user.id;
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
		},
		stands: () => checkCreatorStands(context, current, userId, WHERE),
	});
}

/** `apiKeys.createServiceAsSystem`: the same checks and limits, no member, no session. */
export async function createServiceKeyAsSystem(
	context: Context,
	settings: Settings,
	keys: ApiKeyStore,
	system: SystemPrincipal,
	input: Input,
): Promise<CreatedApiKey<ApiKey>> {
	const actor: unknown = system?.actor;
	return insertServiceKey(context, settings, keys, input, {
		where: SYSTEM_WHERE,
		assert: () => {
			if (typeof actor !== 'string' || actor.length < 1 || actor.length > 200) {
				throw new ApiKeyInvalidError(
					`${SYSTEM_WHERE}: system.actor must be a string of 1 to 200 characters naming the caller`,
					{ field: 'actor' },
				);
			}
		},
		authorize: async (service, owner, scopes) => {
			// No hook, no system key: opting in is a decision of the application.
			// No `userId` on the refusal: the actor is no user of the store.
			if (
				service.authorizeSystem === undefined ||
				!(await service.authorizeSystem({ actor: `${actor}`, owner, scopes }))
			) {
				throw new ApiKeyRefusedError(
					`${SYSTEM_WHERE}: the application refused this service key${
						service.authorizeSystem === undefined
							? ' (apiKeys.service.authorizeSystem is not configured)'
							: ''
					}`,
				);
			}
		},
		stands: async () => {},
	});
}

async function insertServiceKey(
	context: Context,
	settings: Settings,
	keys: ApiKeyStore,
	input: Input,
	creator: Creator,
): Promise<CreatedApiKey<ApiKey>> {
	const { where } = creator;
	const service = settings.service;
	if (service === null) {
		throw new TypeError(`${where} needs janus({ apiKeys: { service } })`);
	}
	const { clock } = context;
	creator.assert();
	const checked = checkServiceInput(settings, input, clock.now(), where);
	// A store without `bound` would drop the owner: a wiring fault, before any write.
	boundMethods(keys, where);

	await creator.authorize(service, checked.owner, checked.scopes);
	const now = clock.now();
	if (
		(await countOwnedStanding(
			keys,
			checked.owner,
			now,
			service.maxActive,
			where,
		)) >= service.maxActive
	) {
		throw limitReached(service.maxActive, where);
	}
	return storeServiceKey(context, settings, keys, service, checked, creator);
}

/** Inserts the checked key, then settles the race guard and the creator. */
async function storeServiceKey(
	context: Context,
	settings: Settings,
	keys: ApiKeyStore,
	service: Service,
	checked: ReturnType<typeof checkServiceInput>,
	creator: Creator,
): Promise<CreatedApiKey<ApiKey>> {
	const { clock } = context;
	const { name, owner, scopes, expiry, details } = checked;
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

	// The count after the insert is the race guard, as for a user's key; a
	// member creator must still stand too, or the key is not theirs to have made.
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
				creator.where,
			);
			if (standing > service.maxActive) {
				throw limitReached(service.maxActive, creator.where);
			}
			await creator.stands();
		})(),
		'a service key',
	);

	return {
		apiKey: toApiKey(settings.prefix, record),
		token: apiKeyToken(settings.prefix, id, secret),
	};
}
